// Jest preserves an inherited NODE_ENV. RN's test renderer has no native view tags.
process.env.NODE_ENV = 'test'

module.exports = {
  preset: 'jest-expo',
  // tests/*.test.cjs use node:test, CanvasKit and JSDOM outside the RN renderer.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/tests/.*\\.test\\.cjs$'],
  verbose: true,
  setupFilesAfterEnv: ['<rootDir>/src/setup.ts'],
  transformIgnorePatterns: [
    'node_modules/(?!(.*(jest-)?@?react-native|.*@react-native(-community)?)|.*expo|.*@react-navigation/.*|.*react-native-svg)'
  ]
}
