import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faMagnifyingGlassLocation,
  faLocationCrosshairs,
  faSpinner,
  faPlus,
  faCheck,
  faTriangleExclamation,
  faCircleInfo,
  faDatabase,
  faFloppyDisk,
} from '@fortawesome/free-solid-svg-icons'
import {
  SEARCH_RADIUS_OPTIONS,
  discoverNearbyOrganizations,
  getCampusLocation,
  getDemoNearbyOrganizations,
  importDiscoveredPartner,
  isDuplicateDiscoveredOrg,
  saveCampusLocation,
} from '../../utils/partnerDiscoveryService'
import { useToast } from '../../context/ToastContext'

export default function DiscoverNearbySection({ user, partners = [], onChanged }) {
  const { addToast } = useToast()
  const mapContainerRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const layerGroupRef = useRef(null)

  const [campus, setCampus] = useState(() => getCampusLocation())
  const [addressInput, setAddressInput] = useState(() => getCampusLocation().address)
  const [latInput, setLatInput] = useState(() => String(getCampusLocation().latitude))
  const [lngInput, setLngInput] = useState(() => String(getCampusLocation().longitude))
  const [radiusInput, setRadiusInput] = useState(() => getCampusLocation().radiusKm)

  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState([])
  const [providerMeta, setProviderMeta] = useState(null)
  const [searchError, setSearchError] = useState('')
  const [hasSearched, setHasSearched] = useState(false)

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return

    const map = L.map(mapContainerRef.current, {
      center: [campus.latitude, campus.longitude],
      zoom: 12,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map)

    const group = L.layerGroup().addTo(map)
    mapInstanceRef.current = map
    layerGroupRef.current = group

    // Ensure Leaflet recalculates dimensions when container resizes or orientation changes
    let observer = null
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      observer = new ResizeObserver(() => {
        map.invalidateSize()
      })
      observer.observe(mapContainerRef.current)
    }

    const initTimer = setTimeout(() => map.invalidateSize(), 150)

    return () => {
      clearTimeout(initTimer)
      observer?.disconnect()
      map.remove()
      mapInstanceRef.current = null
      layerGroupRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync markers whenever campus, results, or partners change
  useEffect(() => {
    const map = mapInstanceRef.current
    const group = layerGroupRef.current
    if (!map || !group) return

    group.clearLayers()

    const lat = Number(campus.latitude)
    const lng = Number(campus.longitude)
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], campus.radiusKm <= 5 ? 13 : campus.radiusKm <= 10 ? 12 : 11)

      // Campus origin marker + radius circle
      L.circle([lat, lng], {
        radius: campus.radiusKm * 1000,
        color: '#138052',
        fillColor: '#138052',
        fillOpacity: 0.08,
        weight: 1.5,
      }).addTo(group)

      L.circleMarker([lat, lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: '#138052',
        fillOpacity: 1,
      })
        .bindPopup(`<strong>Campus Mess Origin</strong><br/>${campus.address}`)
        .addTo(group)
    }

    // Discovered organization markers
    results.forEach(org => {
      if (org.latitude === null || org.longitude === null) return
      L.circleMarker([org.latitude, org.longitude], {
        radius: 7,
        color: '#ffffff',
        weight: 1.5,
        fillColor: org.isDemo ? '#D97706' : '#2563EB',
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<strong>${org.name}</strong><br/>${org.category}${
            org.distanceKm !== null ? `<br/>Approx. ${org.distanceKm} km (straight-line)` : ''
          }`
        )
        .addTo(group)
    })

    // Verified registered partners with coordinates
    partners
      .filter(p => p.verificationStatus === 'Verified' && p.latitude && p.longitude)
      .forEach(p => {
        const pLat = Number(p.latitude)
        const pLng = Number(p.longitude)
        if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) return
        L.circleMarker([pLat, pLng], {
          radius: 7,
          color: '#ffffff',
          weight: 1.5,
          fillColor: '#059669',
          fillOpacity: 0.95,
        })
          .bindPopup(`<strong>${p.name}</strong><br/>Verified ${p.category}`)
          .addTo(group)
      })
  }, [campus, results, partners])

  const handleSaveCampus = (e) => {
    e.preventDefault()
    const res = saveCampusLocation({
      address: addressInput,
      latitude: latInput,
      longitude: lngInput,
      radiusKm: radiusInput,
    })
    if (!res.success) {
      addToast({ message: res.error, type: 'error' })
      return
    }
    setCampus(res.location)
    addToast({ message: 'Campus mess location and search radius saved.', type: 'success' })
  }

  const handleUseGeolocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      addToast({ message: 'Browser geolocation is not supported in this browser.', type: 'error' })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = +pos.coords.latitude.toFixed(6)
        const lng = +pos.coords.longitude.toFixed(6)
        setLatInput(String(lat))
        setLngInput(String(lng))
        const res = saveCampusLocation({
          address: addressInput,
          latitude: lat,
          longitude: lng,
          radiusKm: radiusInput,
        })
        if (res.success) {
          setCampus(res.location)
          addToast({ message: 'Updated campus coordinates from browser geolocation.', type: 'success' })
        }
      },
      () => {
        addToast({
          message: 'Location permission denied or unavailable. Enter campus coordinates manually.',
          type: 'warning',
        })
      }
    )
  }

  const handleSearchNearby = async () => {
    if (searching) return
    setSearchError('')
    setSearching(true)
    setHasSearched(true)

    const res = await discoverNearbyOrganizations({
      latitude: campus.latitude,
      longitude: campus.longitude,
      radiusKm: campus.radiusKm,
    })

    setSearching(false)

    if (!res.success) {
      setSearchError(res.error)
      setResults([])
      setProviderMeta(null)
      addToast({ message: res.error, type: 'warning' })
      return
    }

    setResults(res.results)
    setProviderMeta({ provider: res.provider, attribution: res.attribution })
    addToast({
      message: `Found ${res.results.length} organization(s) via ${res.provider}.`,
      type: 'success',
    })
  }

  const handleLoadDemoDirectory = () => {
    const demo = getDemoNearbyOrganizations(campus)
    setResults(demo)
    setSearchError('')
    setHasSearched(true)
    setProviderMeta({
      provider: 'Optional Demonstration Fallback Directory',
      attribution: 'Simulated organizations for academic demonstration only',
    })
    addToast({
      message: `Loaded ${demo.length} demonstration organizations (labelled as Demo).`,
      type: 'info',
    })
  }

  const handleImport = (org) => {
    const res = importDiscoveredPartner(org, user?.fullName || 'Mess Admin')
    if (!res.success) {
      addToast({ message: res.error, type: res.duplicate ? 'info' : 'error' })
      return
    }
    addToast({
      message: `Imported "${org.name}" as Potential Partner. Verify handling & capacity before allocation.`,
      type: 'success',
    })
    onChanged?.()
  }

  return (
    <div className="btp-admin-workspace">
      {/* Campus Origin Configuration */}
      <form onSubmit={handleSaveCampus} className="btp-safety-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h4>Campus / Mess Origin Location</h4>
          <button type="button" className="btp-btn btp-btn-secondary" onClick={handleUseGeolocation}>
            <FontAwesomeIcon icon={faLocationCrosshairs} />
            Use My Current Location
          </button>
        </div>

        <div className="btp-form-grid">
          <div className="btp-field full">
            <label htmlFor="camp-addr">Campus / Mess Address</label>
            <input
              id="camp-addr"
              className="btp-input"
              value={addressInput}
              onChange={e => setAddressInput(e.target.value)}
            />
          </div>

          <div className="btp-field">
            <label htmlFor="camp-lat">Latitude *</label>
            <input
              id="camp-lat"
              type="number"
              step="any"
              className="btp-input"
              value={latInput}
              onChange={e => setLatInput(e.target.value)}
              required
            />
          </div>

          <div className="btp-field">
            <label htmlFor="camp-lng">Longitude *</label>
            <input
              id="camp-lng"
              type="number"
              step="any"
              className="btp-input"
              value={lngInput}
              onChange={e => setLngInput(e.target.value)}
              required
            />
          </div>

          <div className="btp-field">
            <label htmlFor="camp-rad">Search Radius</label>
            <select
              id="camp-rad"
              className="btp-select"
              value={radiusInput}
              onChange={e => setRadiusInput(Number(e.target.value))}
            >
              {SEARCH_RADIUS_OPTIONS.map(km => (
                <option key={km} value={km}>{km} km</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
          <button type="submit" className="btp-btn btp-btn-secondary">
            <FontAwesomeIcon icon={faFloppyDisk} />
            Save Campus Location
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              className="btp-btn btp-btn-secondary"
              onClick={handleLoadDemoDirectory}
            >
              <FontAwesomeIcon icon={faDatabase} />
              Load Optional Demo Directory
            </button>
            <button
              type="button"
              className="btp-btn btp-btn-primary"
              disabled={searching}
              onClick={handleSearchNearby}
            >
              <FontAwesomeIcon icon={searching ? faSpinner : faMagnifyingGlassLocation} spin={searching} />
              {searching ? 'Searching OpenStreetMap...' : 'Search Nearby Organizations'}
            </button>
          </div>
        </div>
      </form>

      {/* Interactive Leaflet Map */}
      <div className="btp-map-wrap">
        <div ref={mapContainerRef} className="btp-map-canvas" />
        <div className="btp-map-legend">
          <span>
            <i className="btp-dot campus" /> Campus Origin ({campus.radiusKm} km radius)
          </span>
          <span>
            <i className="btp-dot verified" /> Verified Partners
          </span>
          <span>
            <i className="btp-dot osm" /> Discovered (OSM)
          </span>
          <span>
            <i className="btp-dot demo" /> Demo Fallback
          </span>
        </div>
      </div>

      {providerMeta && (
        <div className="notice" style={{ marginTop: 0 }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />
          Source: <strong>{providerMeta.provider}</strong> · Attribution: {providerMeta.attribution}. Distances shown are <strong>approximate straight-line (Haversine)</strong> distances, not road travel distances.
        </div>
      )}

      {searchError && (
        <div className="btp-error-banner" role="alert">
          <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} />
          <span>{searchError}</span>
        </div>
      )}

      {/* Results List */}
      {hasSearched && !searching && results.length === 0 && !searchError ? (
        <div className="btp-empty">
          No organizations were returned by OpenStreetMap within {campus.radiusKm} km. Try increasing the search radius, using your registered partner directory, or loading the optional demonstration directory.
        </div>
      ) : results.length > 0 && (
        <div className="btp-table-wrap">
          <table className="btp-table">
            <thead>
              <tr>
                <th>Organization</th>
                <th>Category</th>
                <th>Address &amp; Contact</th>
                <th>Approx. Distance</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {results.map(org => {
                const alreadyImported = isDuplicateDiscoveredOrg(org, partners)
                return (
                  <tr key={org.providerId}>
                    <td>
                      <strong>{org.name}</strong>
                      {org.isDemo && (
                        <div>
                          <span className="btp-badge pending" style={{ marginTop: 4 }}>Demo</span>
                        </div>
                      )}
                    </td>
                    <td>{org.category}</td>
                    <td>
                      <div>{org.address || 'Address not listed in OSM'}</div>
                      {(org.publicPhone || org.publicEmail) && (
                        <span className="btp-subtext">
                          {[org.publicPhone, org.publicEmail].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </td>
                    <td>
                      {org.distanceKm !== null ? (
                        <>
                          <strong>{org.distanceKm} km</strong>
                          <span className="btp-subtext">approx. straight-line</span>
                        </>
                      ) : (
                        'Coords unavailable'
                      )}
                    </td>
                    <td>
                      <span className="btp-badge neutral">{org.verificationStatus}</span>
                    </td>
                    <td>
                      {alreadyImported ? (
                        <span className="btp-badge">
                          <FontAwesomeIcon icon={faCheck} />
                          In Directory
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btp-btn btp-btn-primary"
                          onClick={() => handleImport(org)}
                        >
                          <FontAwesomeIcon icon={faPlus} />
                          Add as Potential Partner
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
