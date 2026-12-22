import fs from 'node:fs'
import path from 'node:path'
import { generate } from 'selfsigned'

interface StoredTlsCert {
    ips: string[]
    key: string
    cert: string
}

/**
 * Loads or generates a self-signed TLS certificate containing SAN entries for
 * localhost, 127.0.0.1, and all active LAN IPv4 addresses so mobile browsers
 * treat the LAN origin as a Secure Context (required for Geolocation).
 */
export async function getOrCreateTlsCert(ips: string[]): Promise<{ key: string; cert: string }> {
    const isPkg = typeof (process as { pkg?: unknown }).pkg !== 'undefined'
    const baseDir = isPkg ? process.cwd() : path.join(__dirname, '../../')
    const dataDir = path.join(baseDir, 'data')
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true })
    }

    const certFilePath = path.join(dataDir, 'tls-cert.json')
    const sortedIps = [...new Set(ips)].sort()

    if (fs.existsSync(certFilePath)) {
        try {
            const cached = JSON.parse(fs.readFileSync(certFilePath, 'utf8')) as StoredTlsCert
            const sameIps =
                Array.isArray(cached.ips) &&
                cached.ips.length === sortedIps.length &&
                cached.ips.every((ip, idx) => ip === sortedIps[idx])
            if (sameIps && cached.key && cached.cert) {
                return { key: cached.key, cert: cached.cert }
            }
        } catch {
            // Regenerate if cached certificate file is unreadable
        }
    }

    const pems = await generate(
        [{ name: 'commonName', value: 'COSMOS Local Network' }],
        {
            keySize: 2048,
            algorithm: 'sha256',
            notAfterDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
            extensions: [
                { name: 'basicConstraints', cA: false },
                { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
                { name: 'extKeyUsage', serverAuth: true },
                {
                    name: 'subjectAltName',
                    altNames: [
                        { type: 2, value: 'localhost' },
                        { type: 7, ip: '127.0.0.1' },
                        ...sortedIps.map(ip => ({ type: 7 as const, ip })),
                    ],
                },
            ],
        }
    )

    const stored: StoredTlsCert = {
        ips: sortedIps,
        key: pems.private,
        cert: pems.cert,
    }
    fs.writeFileSync(certFilePath, JSON.stringify(stored, null, 2), 'utf8')

    return { key: stored.key, cert: stored.cert }
}
