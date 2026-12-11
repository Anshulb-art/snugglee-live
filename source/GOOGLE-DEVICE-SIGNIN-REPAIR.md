# Google account picker: configuration required
The screenshot's exact error is raised for Google's DEVELOPER_ERROR / code 10. This is a native OAuth configuration mismatch, not a Supabase role problem.

In the Google Cloud project that owns the configured Web OAuth client:
1. Create or correct an OAuth client of type Android.
2. Package: com.snugglee.app.
3. Register the SHA-1 fingerprint of the signing certificate of the installed APK.
4. EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID must be the complete **Web** OAuth client ID from that same project; do not replace it with the Android client ID.

The uploaded Snugglee 3.8.18 build 13 APK verifies with this SHA-1:
99:3F:E4:58:75:9A:2D:05:33:2F:28:79:26:F7:E0:A1:68:5E:68:E4

Your screenshot is build 16, which was not uploaded. Use the above fingerprint only if build 16 retains the same signing key. Inspect the current APK using Android SDK apksigner verify --print-certs, or obtain its signing fingerprint from EAS credentials. Google Play app signing may use a separate certificate and needs its own Android OAuth entry.

No Google Cloud credentials were changed in this session. Native sign-in remains unverified until the OAuth configuration is corrected and tested on the installed build. If only the server-side Android OAuth entry is wrong, correcting it may resolve the existing APK without rebuilding. A wrong embedded Web client ID requires a new compatible update/build.

Official setup: https://react-native-google-signin.github.io/docs/setting-up/get-config-file
Troubleshooting: https://react-native-google-signin.github.io/docs/troubleshooting
