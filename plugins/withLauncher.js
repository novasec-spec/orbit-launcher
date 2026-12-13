// Orbit config plugin: turns the Expo app into an Android home screen.
// Runs on every `npx expo prebuild`, so the generated android/ folder is
// always correct and never needs hand edits.
const { withAndroidManifest, withAndroidStyles, AndroidConfig } = require('expo/config-plugins');

const HOME_CATEGORIES = ['android.intent.category.HOME', 'android.intent.category.DEFAULT'];

function addHomeIntentFilter(androidManifest) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(androidManifest);

  // Launcher-friendly activity flags.
  activity.$['android:launchMode'] = 'singleTask';
  activity.$['android:stateNotNeeded'] = 'true';
  activity.$['android:clearTaskOnLaunch'] = 'true';
  activity.$['android:resumeWhilePaused'] = 'true';
  activity.$['android:windowSoftInputMode'] = 'adjustPan';

  const filters = activity['intent-filter'] || [];
  const main = filters.find((f) =>
    (f.action || []).some((a) => a.$['android:name'] === 'android.intent.action.MAIN')
  );
  if (!main) throw new Error('withLauncher: MAIN intent filter not found on MainActivity');
  main.category = main.category || [];
  for (const name of HOME_CATEGORIES) {
    if (!main.category.some((c) => c.$['android:name'] === name)) {
      main.category.push({ $: { 'android:name': name } });
    }
  }
  activity['intent-filter'] = filters;
  return androidManifest;
}

function setWallpaperTheme(styles) {
  const items = [
    ['android:windowShowWallpaper', 'true'],
    ['android:windowBackground', '@android:color/transparent'],
    ['android:statusBarColor', '@android:color/transparent'],
    ['android:navigationBarColor', '@android:color/transparent'],
  ];
  for (const [name, value] of items) {
    styles = AndroidConfig.Styles.assignStylesValue(styles, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name,
      value,
    });
  }
  return styles;
}

module.exports = function withLauncher(config) {
  config = withAndroidManifest(config, (c) => {
    c.modResults = addHomeIntentFilter(c.modResults);
    return c;
  });
  config = withAndroidStyles(config, (c) => {
    c.modResults = setWallpaperTheme(c.modResults);
    return c;
  });
  return config;
};
