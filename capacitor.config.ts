// Capacitor configuration for future Android APK builds
// Run: npm install @capacitor/core @capacitor/cli @capacitor/android
// Then: npm run build && npx cap sync android

const config = {
  appId: 'com.handcricket.arena',
  appName: 'Hand Cricket Arena',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0B1117',
  },
};

export default config;
