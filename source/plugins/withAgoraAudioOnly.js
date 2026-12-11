const { withAppBuildGradle } = require('@expo/config-plugins');

module.exports = function withAgoraAudioOnly(config) {
  return withAppBuildGradle(config, (config) => {
    if (config.modResults.language !== 'groovy') return config;
    const marker = '// Snugglee: Agora audio-only build';
    if (!config.modResults.contents.includes(marker)) {
      config.modResults.contents += `\n\n${marker}\nconfigurations.configureEach {\n    exclude group: "io.agora.rtc", module: "full-screen-sharing"\n}\n`;
    }
    return config;
  });
};
