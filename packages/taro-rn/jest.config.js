// Match the SDK integration runner even when invoked from a development shell.
process.env.NODE_ENV = 'test'

module.exports = {
  preset: 'jest-expo',
  testEnvironment: 'node',
  // Keep the renderer and root siblings on the same React instance in the host workspace.
  moduleNameMapper: {
    // Metro uses the package's ESM entry for import. Its CommonJS condition is a browser global.
    '^@breezystack/lamejs$': require.resolve('@breezystack/lamejs').replace('lamejs.iife.js', 'lamejs.js'),
    '^react$': require.resolve('react'),
    '^react/jsx-runtime$': require.resolve('react/jsx-runtime'),
    '^react/jsx-dev-runtime$': require.resolve('react/jsx-dev-runtime')
  },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testMatch: ['<rootDir>/__tests__/**/**.test.[jt]s?(x)'],
  transformIgnorePatterns: [
    'node_modules/(?!(.*(jest-)?@?react-native|.*@react-native(-community)?)|.*@breezystack/lamejs|.*expo|.*@react-navigation/.*|.*react-native-svg)'
  ]
}
