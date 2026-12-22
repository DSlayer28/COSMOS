import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Dashboard } from './components/Dashboard'
import { Map } from './components/Map'
import { Chat } from './components/Chat'
import { AlertBanner } from './components/AlertBanner'
import { UsernamePrompt } from './components/UsernamePrompt'
import { socket } from './socket'
import { calculateDistance } from './utils'
import './App.css'

export interface LatLng {
  lat: number
  lng: number
}

function App() {
  const [username, setUsername] = useState<string | null>(localStorage.getItem('chat-username'))
  const [userLocation, setUserLocation] = useState<LatLng | null>(null)
  const lastLocationSent = useRef<{ time: number; lat: number; lng: number } | null>(null)
  const pendingLocation = useRef<LatLng | null>(null)

  const publishLocation = useCallback((coords: LatLng, force = false) => {
    setUserLocation(coords)
    const now = Date.now()
    const last = lastLocationSent.current
    const movedEnough = !last || calculateDistance(last.lat, last.lng, coords.lat, coords.lng) > 20
    const timeElapsed = !last || (now - last.time > 15000)

    if (!force && !movedEnough && !timeElapsed) return

    if (socket.connected) {
      socket.emit('location-update', coords)
      lastLocationSent.current = { time: now, lat: coords.lat, lng: coords.lng }
      pendingLocation.current = null
    } else {
      pendingLocation.current = coords
    }
  }, [])

  // Share this device's location as soon as the user enters the app
  useEffect(() => {
    if (!username) return

    const flushPending = () => {
      const coords = pendingLocation.current ?? (lastLocationSent.current
        ? { lat: lastLocationSent.current.lat, lng: lastLocationSent.current.lng }
        : null)
      if (coords && socket.connected) {
        socket.emit('location-update', coords)
        lastLocationSent.current = { time: Date.now(), lat: coords.lat, lng: coords.lng }
        pendingLocation.current = null
      }
    }

    socket.on('connect', flushPending)

    let watchId: number | null = null
    if ('geolocation' in navigator && window.isSecureContext) {
      const onPosition = (pos: GeolocationPosition) => {
        publishLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      }
      const onError = (err: GeolocationPositionError) => {
        console.warn('Geolocation error:', err)
      }
      const geoOpts: PositionOptions = {
        timeout: 10000,
        enableHighAccuracy: true,
        maximumAge: 5000,
      }

      navigator.geolocation.getCurrentPosition(onPosition, onError, geoOpts)
      watchId = navigator.geolocation.watchPosition(onPosition, onError, geoOpts)
    }

    return () => {
      socket.off('connect', flushPending)
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId)
      }
    }
  }, [username, publishLocation])

  const handleJoined = (name: string) => {
    setUsername(name)
    socket.io.opts.query = { ...socket.io.opts.query, name }
    socket.disconnect()
    socket.connect()
  }

  if (!username) {
    return <UsernamePrompt onJoined={handleJoined} />
  }

  return (
    <BrowserRouter>
      <AlertBanner />
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route
          path="/map"
          element={
            <Map
              userLocation={userLocation}
              onSetUserLocation={(coords) => publishLocation(coords, true)}
            />
          }
        />
        <Route path="/chat" element={<Chat />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
