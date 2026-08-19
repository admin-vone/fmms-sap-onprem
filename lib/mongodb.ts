import mongoose from 'mongoose'
import type { MongoClient, Db } from 'mongodb'

const MONGODB_URI = process.env.MONGODB_URI || ''

// Strongly type a global cache to avoid creating multiple connections in dev
type MongooseCache = {
  conn: typeof mongoose | null
  promise: Promise<typeof mongoose> | null
}

declare global {
  // eslint-disable-next-line no-var
  var __mongoose_cache__: MongooseCache | undefined
}

const globalWithCache = global as typeof globalThis & {
  __mongoose_cache__?: MongooseCache
}

let cached: MongooseCache = globalWithCache.__mongoose_cache__ ?? { conn: null, promise: null }
globalWithCache.__mongoose_cache__ = cached

async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn) {
    return cached.conn
  }

  if (!cached.promise) {
    if (!MONGODB_URI) {
      throw new Error("MONGODB_URI not defined")
    }
    const opts = { bufferCommands: false, maxPoolSize: 10 } as const
    cached.promise = mongoose.connect(MONGODB_URI, opts).then((m) => m)
  }

  try {
    cached.conn = await cached.promise
  } catch (error) {
    cached.promise = null
    throw error
  }

  return cached.conn
}

// Native-driver access ({ client, db }) for the ~38 routes that run direct collection queries.
// Audit 3.4: this used to open a SECOND connection pool (its own MongoClient). It now reuses the ONE
// mongoose pool — mongoose owns a single MongoClient, and we expose its underlying native client + the
// 'cmms' Db here. The return signature is unchanged and every caller uses only `db`, so behaviour is
// identical; there is simply one pool instead of two.
export async function connectToDatabase(): Promise<{ client: MongoClient; db: Db }> {
  await connectDB()
  // mongoose bundles the mongodb driver; bridge its client type to the app's `mongodb` types.
  const client = mongoose.connection.getClient() as unknown as MongoClient
  const db = client.db('cmms') // the same database the previous native path selected explicitly
  return { client, db }
}

export default connectDB
