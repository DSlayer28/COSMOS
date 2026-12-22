import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

interface NetworkUrlOption {
    name: string
    ip: string
    url: string
}

interface ShareQRModalProps {
    isOpen: boolean
    onClose: () => void
}

/**
 * Displays a locally-generated QR code for the server's LAN URL so nearby
 * devices on the same WiFi or hotspot can scan and join without typing an IP.
 */
export function ShareQRModal({ isOpen, onClose }: ShareQRModalProps) {
    const [urls, setUrls] = useState<NetworkUrlOption[]>([])
    const [selectedUrl, setSelectedUrl] = useState<string>(window.location.origin)
    const [qrDataUrl, setQrDataUrl] = useState<string>('')
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        if (!isOpen) return

        const apiBase = window.location.port !== '3001'
            ? `${window.location.protocol}//${window.location.hostname}:3001`
            : window.location.origin

        let cancelled = false
        fetch(`${apiBase}/api/network-info`)
            .then(res => res.json())
            .then((data: { url?: string; urls?: NetworkUrlOption[] }) => {
                if (cancelled) return
                const list = Array.isArray(data.urls) ? data.urls : []
                setUrls(list)
                setSelectedUrl(data.url || list[0]?.url || window.location.origin)
            })
            .catch(() => {
                if (!cancelled) {
                    setUrls([])
                    setSelectedUrl(window.location.origin)
                }
            })

        return () => {
            cancelled = true
        }
    }, [isOpen])

    useEffect(() => {
        if (!isOpen || !selectedUrl) return
        let cancelled = false
        QRCode.toDataURL(selectedUrl, {
            width: 240,
            margin: 2,
            color: { dark: '#020617', light: '#ffffff' },
        })
            .then(dataUrl => {
                if (!cancelled) setQrDataUrl(dataUrl)
            })
            .catch(() => {
                if (!cancelled) setQrDataUrl('')
            })

        return () => {
            cancelled = true
        }
    }, [isOpen, selectedUrl])

    useEffect(() => {
        if (!isOpen) return
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [isOpen, onClose])

    if (!isOpen) return null

    const handleCopy = async () => {
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(selectedUrl)
            } else {
                const input = document.createElement('input')
                input.value = selectedUrl
                document.body.appendChild(input)
                input.select()
                document.execCommand('copy')
                document.body.removeChild(input)
            }
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        } catch {
            // Clipboard access may be denied on some mobile browsers
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4 cosmos-fade-in"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-qr-title"
        >
            <div
                className="relative w-full max-w-sm bg-slate-900/95 border border-white/10 rounded-3xl p-6 shadow-2xl text-center"
                onClick={e => e.stopPropagation()}
            >
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center text-sm transition-colors"
                    aria-label="Close QR code modal"
                >
                    ✕
                </button>

                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-indigo-400 mb-1">
                    Invite Nearby Devices
                </p>
                <h2 id="share-qr-title" className="text-xl font-black text-white mb-2">
                    Scan to Join COSMOS
                </h2>
                <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                    Anyone on the same Wi-Fi or hotspot can scan this code with their camera to open COSMOS.
                </p>

                <div className="inline-flex items-center justify-center bg-white rounded-2xl p-3 shadow-lg mb-4">
                    {qrDataUrl ? (
                        <img
                            src={qrDataUrl}
                            alt={`QR code for ${selectedUrl}`}
                            className="w-52 h-52 block"
                        />
                    ) : (
                        <div className="w-52 h-52 flex items-center justify-center text-slate-500 text-xs">
                            Generating QR...
                        </div>
                    )}
                </div>

                {urls.length > 1 && (
                    <div className="flex flex-wrap justify-center gap-1.5 mb-3">
                        {urls.map(opt => (
                            <button
                                key={opt.url}
                                onClick={() => setSelectedUrl(opt.url)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                    selectedUrl === opt.url
                                        ? 'bg-indigo-600/30 border-indigo-400/50 text-indigo-200'
                                        : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                                }`}
                            >
                                {opt.name}
                            </button>
                        ))}
                    </div>
                )}

                <div className="flex items-center gap-2 bg-slate-950/80 border border-white/[0.08] rounded-xl px-3 py-2">
                    <code className="flex-1 text-xs text-slate-200 truncate text-left select-all">
                        {selectedUrl}
                    </code>
                    <button
                        onClick={handleCopy}
                        className="px-2.5 py-1 rounded-lg bg-[#FFFDD0] hover:bg-white text-slate-900 text-[11px] font-bold transition-colors shrink-0"
                    >
                        {copied ? 'Copied!' : 'Copy'}
                    </button>
                </div>
            </div>
        </div>
    )
}
