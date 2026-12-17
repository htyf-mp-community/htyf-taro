// lottie-miniprogram 1.0.12 assigns its own XHR polyfill to an undeclared
// variable in strict mode. Scope it to this one module, never to the app.
module.exports = source => 'var XMLHttpRequest;\n' + source
