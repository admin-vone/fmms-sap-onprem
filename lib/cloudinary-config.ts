
// Remove Cloudinary secrets entirely from the frontend.
// TODO: If Cloudinary logic is ever revived, its secrets belong strictly in the server/.env

/**
 * Where the browser posts uploads.
 *
 * DEFAULT IS SAME-ORIGIN (''), which makes the request go to `/api/media/upload` on whatever host
 * the user actually loaded the app from, and nginx routes it to the Express tier.
 *
 * This is the fix for release-runbook Issue 7, which cost days: `NEXT_PUBLIC_SERVER_URL` is baked
 * into the browser bundle at BUILD time, and it was baked as `http://localhost:5001` — meaning every
 * client PC tried to upload to ITSELF. A same-origin relative path cannot have that bug, because
 * there is no host to get wrong.
 *
 * ⚠️ This is NOT the banned "localhost fallback": it introduces no host at all. Setting
 * NEXT_PUBLIC_SERVER_URL still overrides it, for a split-origin deployment.
 */
const baseUrl = process.env.NEXT_PUBLIC_SERVER_URL ?? ''
/**
 * Upload an image or video to the local CMMS backend backend.
 * Replaces the previous `uploadToCloudinary` functional signature perfectly.
 */
export const uploadToCloudinary = async (file: File, folder = 'assets'): Promise<string> => {
  console.log('🔧 LOCAL UPLOAD STARTED (replaced Cloudinary)')
  
  try {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('folder', folder)

    // Send the file to our new local backend endpoint
    // The app stores its token in localStorage (see lib/api.ts). This used to read a COOKIE that
    // nothing ever sets, so uploads went out with NO Authorization header at all — which is why
    // /api/media/upload had to stay unauthenticated. Fixed here first, then the route was locked.
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth-token') : null
    
    console.log('📤 Uploading to local Node server...')
    const uploadUrl = `${baseUrl}/api/media/upload`
    console.log("🌐 Upload API URL:", uploadUrl)
    const response = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    })

    const result = await response.json()

    if (!response.ok) {
      throw new Error(`Upload failed: ${result.message || 'Unknown error'}`)
    }

    if (result.secure_url) {
      console.log('✅ Upload successful! Local URL:', result.secure_url)
      // Return the string path (e.g. "/media/assets/123.webp")
      return result.secure_url
    } else {
      throw new Error('No secure_url returned from backend')
    }

  } catch (error) {
    console.error('❌ Local upload failed:', error)
    // This used to swallow the error and return a `/placeholder.svg?...` URL, so the function
    // NEVER rejected: a failed upload was saved as a successful one. A technician photographed a
    // breakdown, the upload 401'd or timed out, the record saved with a placeholder, and the UI
    // reported success — the evidence was gone and nobody was told.
    //
    // Every one of the 10 call sites already wraps this in its own try/catch with an error toast,
    // and those catches were unreachable dead code until now. Throwing is what makes them run:
    // the record still saves, that one file is absent, and the user is told which one failed.
    throw error instanceof Error ? error : new Error(String(error))
  }
}

/**
 * Delete a media file from the local server.
 * Accepts the relative `/media/...` path.
 */
export const deleteFromCloudinary = async (publicId: string, resourceType: 'image' | 'video' = 'image'): Promise<boolean> => {
  try {
    console.log(`🗑️ Deleting ${resourceType} locally:`, publicId)
    
    // Ignore if this is still a legacy remote Cloudinary URL (must be manually deleted or ignored)
    if (publicId.startsWith('http') || publicId.includes('cloudinary')) {
      console.log(`⚠️ Skipping explicit deletion of legacy Cloudinary URL: ${publicId}`)
      return true
    }

    // The app stores its token in localStorage (see lib/api.ts). This used to read a COOKIE that
    // nothing ever sets, so uploads went out with NO Authorization header at all — which is why
    // /api/media/upload had to stay unauthenticated. Fixed here first, then the route was locked.
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth-token') : null
    const uploadUrl = `${baseUrl}/api/media/upload`
    const response = await fetch(uploadUrl, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ path: publicId })
    })

    const result = await response.json()
    if (!response.ok) {
      console.error('Failed to delete media:', result.message)
      return false
    }

    return true
  } catch (error) {
    console.error('Error deleting local media:', error)
    return false
  }
}