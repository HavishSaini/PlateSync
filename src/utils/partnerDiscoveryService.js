// ─── Hybrid Partner Discovery Service (Phase 3) ──────────────────────────────
// Manages persistent campus/mess origin location, Haversine straight-line
// distance calculations, throttled/cached OpenStreetMap Overpass API discovery,
// optional demonstration fallback directory, and duplicate-safe partner import.
// ---------------------------------------------------------------------------

import { addPartner, getAllPartners } from './donationPartnerStorage'

export const CAMPUS_LOCATION_KEY = 'plateSyncCampusLocation'
export const DISCOVERY_CACHE_KEY = 'plateSyncDiscoveryCache'
export const SEARCH_RADIUS_OPTIONS = [2, 5, 10, 20]

const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter'
const CACHE_TTL_MS = 10 * 60 * 1000 // 10 minutes
const THROTTLE_MS = 3000 // 3 seconds between live Overpass requests

let lastRequestTimestamp = 0

export const DEFAULT_CAMPUS_LOCATION = {
  address: 'Chitkara University Campus Mess, Rajpura, Punjab',
  latitude: 30.5161,
  longitude: 76.6598,
  radiusKm: 10,
  updatedAt: null,
}

// ── Campus Location Persistence ──────────────────────────────────────────────

export function getCampusLocation() {
  try {
    const raw = localStorage.getItem(CAMPUS_LOCATION_KEY)
    if (!raw) return { ...DEFAULT_CAMPUS_LOCATION }
    const parsed = JSON.parse(raw)
    const lat = Number(parsed?.latitude)
    const lng = Number(parsed?.longitude)
    const radius = Number(parsed?.radiusKm)
    return {
      address: String(parsed?.address || DEFAULT_CAMPUS_LOCATION.address).trim(),
      latitude: Number.isFinite(lat) ? lat : DEFAULT_CAMPUS_LOCATION.latitude,
      longitude: Number.isFinite(lng) ? lng : DEFAULT_CAMPUS_LOCATION.longitude,
      radiusKm: SEARCH_RADIUS_OPTIONS.includes(radius) ? radius : 10,
      updatedAt: parsed?.updatedAt || null,
    }
  } catch {
    return { ...DEFAULT_CAMPUS_LOCATION }
  }
}

export function saveCampusLocation({ address, latitude, longitude, radiusKm }) {
  const lat = Number(latitude)
  const lng = Number(longitude)
  const rad = Number(radiusKm)

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { success: false, error: 'Latitude must be between -90 and 90.' }
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { success: false, error: 'Longitude must be between -180 and 180.' }
  }

  const record = {
    address: String(address || '').trim() || 'Campus Mess Origin',
    latitude: +lat.toFixed(6),
    longitude: +lng.toFixed(6),
    radiusKm: SEARCH_RADIUS_OPTIONS.includes(rad) ? rad : 10,
    updatedAt: new Date().toISOString(),
  }

  try {
    localStorage.setItem(CAMPUS_LOCATION_KEY, JSON.stringify(record))
    return { success: true, location: record }
  } catch {
    return { success: false, error: 'Unable to save campus location to localStorage.' }
  }
}

// ── Haversine Straight-Line Distance ─────────────────────────────────────────

export function calculateHaversineKm(lat1, lon1, lat2, lon2) {
  const a1 = Number(lat1)
  const o1 = Number(lon1)
  const a2 = Number(lat2)
  const o2 = Number(lon2)
  if (
    lat1 === '' || lon1 === '' || lat2 === '' || lon2 === '' ||
    lat1 === null || lon1 === null || lat2 === null || lon2 === null ||
    !Number.isFinite(a1) || !Number.isFinite(o1) || !Number.isFinite(a2) || !Number.isFinite(o2)
  ) {
    return null
  }
  const R = 6371 // Earth radius in km
  const toRad = deg => (deg * Math.PI) / 180
  const dLat = toRad(a2 - a1)
  const dLon = toRad(o2 - o1)
  const sinLat = Math.sin(dLat / 2)
  const sinLon = Math.sin(dLon / 2)
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * sinLon * sinLon
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
  return +(R * c).toFixed(2)
}

// ── Overpass Normalization & Caching ─────────────────────────────────────────

function mapOsmTagsToCategory(tags = {}) {
  const sf = String(tags.social_facility || '').toLowerCase()
  const am = String(tags.amenity || '').toLowerCase()
  const name = String(tags.name || '').toLowerCase()

  if (sf === 'food_bank' || am === 'food_bank' || name.includes('food bank')) return 'Food Bank'
  if (sf === 'soup_kitchen' || am === 'soup_kitchen' || name.includes('kitchen') || name.includes('langar')) {
    return 'Community Kitchen'
  }
  if (sf === 'shelter' || am === 'shelter' || name.includes('shelter')) return 'Homeless Shelter'
  if (sf === 'group_home' || name.includes('orphan') || name.includes('bal')) return 'Orphanage'
  if (sf === 'assisted_living' || name.includes('old age') || name.includes('senior')) return 'Old Age Home'
  if (tags.office === 'ngo' || tags.charity) return 'NGO'
  return 'Other Eligible Charitable Organization'
}

function buildAddressFromTags(tags = {}) {
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
    tags['addr:state'],
  ].filter(Boolean)
  return parts.join(', ')
}

export function normalizeOverpassElement(el, originLat, originLng) {
  const tags = el?.tags || {}
  const name = String(tags.name || '').trim()
  if (!name) return null

  const lat = el.lat ?? el.center?.lat ?? null
  const lng = el.lon ?? el.center?.lon ?? null
  const distKm = calculateHaversineKm(originLat, originLng, lat, lng)

  return {
    providerId: `osm:${el.type || 'node'}:${el.id}`,
    name,
    category: mapOsmTagsToCategory(tags),
    address: buildAddressFromTags(tags),
    city: String(tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || '').trim(),
    area: String(tags['addr:suburb'] || tags['addr:neighbourhood'] || '').trim(),
    latitude: lat !== null && Number.isFinite(Number(lat)) ? Number(lat) : null,
    longitude: lng !== null && Number.isFinite(Number(lng)) ? Number(lng) : null,
    distanceKm: distKm,
    publicPhone: String(tags.phone || tags['contact:phone'] || '').trim(),
    publicEmail: String(tags.email || tags['contact:email'] || '').trim(),
    openingHours: String(tags.opening_hours || '').trim(),
    verificationStatus: 'Potential Partner',
    providerName: 'OpenStreetMap (Overpass API)',
    isDemo: false,
  }
}

function readCache(cacheKey) {
  try {
    const raw = localStorage.getItem(DISCOVERY_CACHE_KEY)
    if (!raw) return null
    const cache = JSON.parse(raw)
    const hit = cache?.[cacheKey]
    if (!hit || Date.now() - hit.timestamp > CACHE_TTL_MS) return null
    return hit.results
  } catch {
    return null
  }
}

function writeCache(cacheKey, results) {
  try {
    const raw = localStorage.getItem(DISCOVERY_CACHE_KEY)
    const cache = raw ? JSON.parse(raw) : {}
    cache[cacheKey] = { timestamp: Date.now(), results }
    localStorage.setItem(DISCOVERY_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Explicit OpenStreetMap Overpass discovery search.
 * Never silently replaces failed searches with fictional organizations.
 */
export async function discoverNearbyOrganizations({
  latitude,
  longitude,
  radiusKm = 10,
  fetcher = typeof fetch !== 'undefined' ? fetch : null,
}) {
  const lat = Number(latitude)
  const lng = Number(longitude)
  const rad = Number(radiusKm)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { success: false, error: 'Valid campus latitude and longitude are required.', results: [] }
  }

  const cacheKey = `${lat.toFixed(3)}_${lng.toFixed(3)}_${rad}`
  const cached = readCache(cacheKey)
  if (cached) {
    return {
      success: true,
      fromCache: true,
      provider: 'OpenStreetMap Overpass API (Cached)',
      attribution: '© OpenStreetMap contributors (ODbL)',
      results: cached,
    }
  }

  const nowMs = Date.now()
  if (nowMs - lastRequestTimestamp < THROTTLE_MS) {
    return {
      success: false,
      throttled: true,
      error: 'Please wait a moment before sending another discovery request (rate-limit protection).',
      results: [],
    }
  }

  if (!fetcher) {
    return {
      success: false,
      error: 'Fetch API is unavailable in this environment.',
      results: [],
    }
  }

  const radiusMeters = Math.round(rad * 1000)
  const query = `
[out:json][timeout:15];
(
  node["amenity"~"social_facility|soup_kitchen|food_bank|shelter"](around:${radiusMeters},${lat},${lng});
  way["amenity"~"social_facility|soup_kitchen|food_bank|shelter"](around:${radiusMeters},${lat},${lng});
  node["social_facility"~"food_bank|soup_kitchen|shelter|group_home|assisted_living"](around:${radiusMeters},${lat},${lng});
  way["social_facility"~"food_bank|soup_kitchen|shelter|group_home|assisted_living"](around:${radiusMeters},${lat},${lng});
  node["office"="ngo"](around:${radiusMeters},${lat},${lng});
  way["office"="ngo"](around:${radiusMeters},${lat},${lng});
);
out center 40;
`.trim()

  lastRequestTimestamp = nowMs

  try {
    const response = await fetcher(OVERPASS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
    })

    if (!response.ok) {
      const msg =
        response.status === 429
          ? 'OpenStreetMap Overpass API rate limit reached (HTTP 429). Please wait a few seconds or use your registered partner directory.'
          : `OpenStreetMap Overpass API returned HTTP ${response.status}.`
      return { success: false, error: msg, results: [] }
    }

    const data = await response.json()
    const elements = Array.isArray(data?.elements) ? data.elements : []
    const normalized = elements
      .map(el => normalizeOverpassElement(el, lat, lng))
      .filter(Boolean)
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))

    writeCache(cacheKey, normalized)
    return {
      success: true,
      fromCache: false,
      provider: 'OpenStreetMap Overpass API',
      attribution: '© OpenStreetMap contributors (ODbL)',
      results: normalized,
    }
  } catch {
    return {
      success: false,
      error:
        'Unable to reach OpenStreetMap Overpass API (network/CORS error). Your registered partner directory remains available, or you may load the explicitly labelled demonstration fallback.',
      results: [],
    }
  }
}

// ── Optional Demonstration Directory Fallback ────────────────────────────────

export function getDemoNearbyOrganizations(campusLocation) {
  const lat = Number(campusLocation?.latitude ?? DEFAULT_CAMPUS_LOCATION.latitude)
  const lng = Number(campusLocation?.longitude ?? DEFAULT_CAMPUS_LOCATION.longitude)

  const demoList = [
    {
      providerId: 'demo:org:1',
      name: 'Demo — Annapurna Community Kitchen',
      category: 'Community Kitchen',
      address: 'Near Bus Stand, Rajpura',
      city: 'Rajpura',
      area: 'Central Market',
      latitude: +(lat + 0.015).toFixed(6),
      longitude: +(lng + 0.012).toFixed(6),
      publicPhone: '',
      publicEmail: '',
      openingHours: '',
      verificationStatus: 'Potential Partner',
      providerName: 'Demonstration Fallback Directory',
      isDemo: true,
    },
    {
      providerId: 'demo:org:2',
      name: 'Demo — Ashiana Senior Care Home',
      category: 'Old Age Home',
      address: 'Patiala Road Sector 4',
      city: 'Rajpura',
      area: 'Sector 4',
      latitude: +(lat - 0.022).toFixed(6),
      longitude: +(lng + 0.019).toFixed(6),
      publicPhone: '',
      publicEmail: '',
      openingHours: '',
      verificationStatus: 'Potential Partner',
      providerName: 'Demonstration Fallback Directory',
      isDemo: true,
    },
    {
      providerId: 'demo:org:3',
      name: 'Demo — Hope Food Recovery Collective',
      category: 'Food Recovery Agency',
      address: 'GT Road Industrial Area',
      city: 'Rajpura',
      area: 'GT Road',
      latitude: +(lat + 0.031).toFixed(6),
      longitude: +(lng - 0.024).toFixed(6),
      publicPhone: '',
      publicEmail: '',
      openingHours: '',
      verificationStatus: 'Potential Partner',
      providerName: 'Demonstration Fallback Directory',
      isDemo: true,
    },
  ]

  return demoList.map(item => ({
    ...item,
    distanceKm: calculateHaversineKm(lat, lng, item.latitude, item.longitude),
  }))
}

// ── Duplicate-Safe Partner Import ────────────────────────────────────────────

export function isDuplicateDiscoveredOrg(org, existingPartners = getAllPartners(true)) {
  if (!org) return false
  const normName = String(org.name || '').trim().toLowerCase()
  const normCity = String(org.city || org.area || '').trim().toLowerCase()

  return existingPartners.some(p => {
    if (org.providerId && p.registrationRef && p.registrationRef === org.providerId) {
      return true
    }
    const pName = String(p.name || '').trim().toLowerCase()
    const pCity = String(p.city || p.area || '').trim().toLowerCase()
    if (pName === normName && (!normCity || !pCity || pCity === normCity)) {
      return true
    }
    return false
  })
}

export function importDiscoveredPartner(org, adminName = 'Mess Admin') {
  const existing = getAllPartners(true)
  if (isDuplicateDiscoveredOrg(org, existing)) {
    return {
      success: false,
      duplicate: true,
      error: `"${org.name}" is already in the partner directory.`,
    }
  }

  return addPartner({
    name: org.name,
    category: org.category,
    address: org.address,
    city: org.city,
    area: org.area,
    latitude: org.latitude ?? '',
    longitude: org.longitude ?? '',
    registrationRef: org.providerId || '',
    contactPhone: org.publicPhone || '',
    contactEmail: org.publicEmail || '',
    operatingHours: org.openingHours || '',
    capacityEstimateKg: 0, // Never invented; admin confirms manually
    pickupAvailable: false,
    verificationStatus: 'Potential Partner',
    internalNotes: org.isDemo
      ? 'Imported from optional demonstration fallback directory.'
      : `Imported from ${org.providerName || 'OpenStreetMap'}. Confirm capacity and handling before verification.`,
    createdBy: adminName,
  })
}
