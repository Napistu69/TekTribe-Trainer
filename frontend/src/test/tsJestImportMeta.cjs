const { TsJestTransformer } = require('ts-jest');

const transformer = new TsJestTransformer({
  tsconfig: {
    module: 'commonjs',
    moduleResolution: 'node',
    esModuleInterop: true,
    jsx: 'react-jsx',
    isolatedModules: true,
  },
});

module.exports = {
  process(sourceText, sourcePath, options) {
    const rewritten = sourceText.replace(
      /import\.meta\.env/g,
      '(globalThis.__VITE_ENV__ || process.env)',
    );
    return transformer.process(rewritten, sourcePath, options);
  },
  getCacheKey(sourceText, sourcePath, options) {
    return `${transformer.getCacheKey(sourceText, sourcePath, options)}:import-meta-env`;
  },
};
