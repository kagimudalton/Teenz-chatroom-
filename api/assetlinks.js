// Serves /.well-known/assetlinks.json so Android lets the Teenz app open teenz-chatroom.vercel.app/u/... links.
// Needs the env var ANDROID_SHA256 (the app's signing fingerprint, shown in the GitHub Actions build summary).
export default function handler(req, res) {
  const fp = (process.env.ANDROID_SHA256 || '').trim().toUpperCase()
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'public, max-age=300')
  if (!fp) return res.status(404).json([])
  res.status(200).json([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: 'com.teenz.chatroom', sha256_cert_fingerprints: fp.split(',').map((x) => x.trim()) },
  }])
}
