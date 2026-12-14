module.exports = {
  coverageDirectory: 'coverage',
  transform: {
    '^.+\\.tsx?$': ['babel-jest', {
      presets: ['@babel/preset-typescript'],
      plugins: ['@babel/plugin-transform-modules-commonjs']
    }]
  },
  testEnvironment: 'node',
  testRegex: '/__tests__/.*.spec.tsx?$'
}
