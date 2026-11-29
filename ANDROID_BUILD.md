# Building the Android app (APK)

The APK is built by GitHub for free. The web code is bundled INSIDE the app (it does not load a website).

## One-time setup: add your keys as GitHub Secrets
GitHub repo -> Settings -> Secrets and variables -> Actions -> New repository secret.
Add each of these (same values as your Vercel environment variables):

VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
VITE_FIREBASE_MEASUREMENT_ID
VITE_CLOUDINARY_CLOUD_NAME
VITE_CLOUDINARY_UPLOAD_PRESET

## Build
GitHub repo -> Actions -> "Build Android APK" -> Run workflow (it also runs on pushes that change the app).
When it finishes (about 10 minutes), open the run and download the artifact `teenz-chat-apk`.
Unzip it, send `app-debug.apk` to your phone, and install it (allow "install unknown apps" if asked).

## Optional: calls between phones on mobile data (TURN relay)
Add one more GitHub secret (and the same name in Vercel -> Environment Variables):
VITE_TURN_API_URL = the credentials URL from your TURN provider
(e.g. Metered: https://YOURAPP.metered.live/api/v1/turn/credentials?apiKey=YOUR_KEY)
