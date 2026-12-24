const { withGradleProperties } = require('@expo/config-plugins');

module.exports = function withAndroidArchitectures(config) {
  return withGradleProperties(config, (configWithProps) => {
    const properties = configWithProps.modResults;
    const architectures = properties.find((item) => item.type === 'property' && item.key === 'reactNativeArchitectures');

    if (architectures) architectures.value = 'arm64-v8a';
    else properties.push({ type: 'property', key: 'reactNativeArchitectures', value: 'arm64-v8a' });

    const llamaVariants = properties.find((item) => item.type === 'property' && item.key === 'rnllamaVariants');
    if (llamaVariants) llamaVariants.value = 'rnllama,rnllama_v8,rnllama_v8_2_dotprod';
    else properties.push({ type: 'property', key: 'rnllamaVariants', value: 'rnllama,rnllama_v8,rnllama_v8_2_dotprod' });

    return configWithProps;
  });
};
