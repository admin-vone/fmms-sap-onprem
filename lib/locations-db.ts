/**
 * Location asset-count maintenance.
 *
 * These two functions used to live in `app/api/locations/route.ts` and were EXPORTED from it, which
 * a Next route file may not do: a route module may only export handlers and route config, so the
 * generated `.next/types` check failed on it. `app/api/locations/update-asset-counts/route.ts`
 * imported `updateAllLocationAssetCounts` from the route module itself. Moved here verbatim.
 *
 * NOTE (pre-existing, not introduced here): `fetchAssetCountsByLocation` reaches the app's own
 * `/api/assets` endpoint over HTTP rather than querying Mongo directly. That is the known
 * self-HTTP anti-pattern logged in STATE.md; it is preserved as-is by this move.
 */
import type { NextRequest } from 'next/server';
import connectDB from '@/lib/mongodb';
import Location from '@/models/Location';
import { fetchAllPages } from '@/lib/fetch-all-pages';

export async function fetchAssetCountsByLocation(request: NextRequest): Promise<Record<string, number>> {
  try {
    // Extract authentication token from the incoming request
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '') ||
                  request.cookies.get('auth-token')?.value;

    if (!token) {
      console.warn('No authentication token available for asset count calculation');
      return {};
    }

    // Every asset must be counted, and the list endpoint caps page size — walk the pages.
    const allAssets = await fetchAllPages<any>(async (page, limit) => {
      const response = await fetch(`${request.nextUrl.origin}/api/assets?page=${page}&limit=${limit}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        console.warn(`Failed to fetch assets for location count calculation: ${response.status} ${response.statusText}`);
        return { items: [], totalPages: 1 };
      }

      const data = await response.json();
      return {
        items: data.data?.assets || [],
        totalPages: data.data?.pagination?.totalPages ?? 1,
      };
    });

    // Count assets by location
    const locationCounts: Record<string, number> = {};
    allAssets.forEach((asset: any) => {
      if (asset.location) {
        locationCounts[asset.location] = (locationCounts[asset.location] || 0) + 1;
      }
    });

    console.log(`Successfully calculated asset counts for ${Object.keys(locationCounts).length} locations from ${allAssets.length} assets`);
    return locationCounts;
  } catch (error) {
    console.error('Error fetching assets for location count:', error);
    return {};
  }
}

export async function updateAllLocationAssetCounts(request: NextRequest) {
  try {
    await connectDB();

    const assetCounts = await fetchAssetCountsByLocation(request);

    // Update all locations with their current asset counts
    const updatePromises = Object.entries(assetCounts).map(([locationName, count]) =>
      Location.updateOne(
        { name: locationName },
        { $set: { assetCount: count } }
      )
    );

    // Reset count to 0 for locations with no assets
    const locationsWithAssets = Object.keys(assetCounts);
    await Location.updateMany(
      { name: { $nin: locationsWithAssets } },
      { $set: { assetCount: 0 } }
    );

    await Promise.all(updatePromises);

    console.log('Successfully updated asset counts for all locations');
    return true;
  } catch (error) {
    console.error('Error updating location asset counts:', error);
    return false;
  }
}
