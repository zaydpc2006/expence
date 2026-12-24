const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
let values = [], cursor = 0, firstRender = true, dark = false, now = 1000;
let timers = [], routes = [], alerts = [], profile;
const hooks = {
  ...React,
  useState(initial) {
    const index = cursor++;
    if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
    return [values[index], (next) => { values[index] = typeof next === 'function' ? next(values[index]) : next; }];
  },
  useEffect(effect) { if (firstRender) effect(); },
};
const native = new Proxy({ Platform: { OS: 'android' }, Alert: { alert: (...args) => alerts.push(args) } }, { get: (target, key) => target[key] ?? key });
const originalLoad = Module._load;
Module._load = function (name, parent, isMain) {
  if (/\.(?:png|jpe?g)$/i.test(name)) return 1;
  if (name === 'react' && /(?:StartupScreen|LoginScreen)\.tsx$/.test(parent?.filename ?? '')) return hooks;
  if (name === 'react-native') return native;
  if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
  if (name === '@expo/vector-icons') return { Feather: 'Feather', Ionicons: 'Ionicons' };
  if (name === 'expo-image') return { Image: 'Image' };
  if (name === 'expo-router') return { router: { push: (path) => routes.push(path), replace: (path) => routes.push(path) } };
  if (name.endsWith('BrandMark')) return { BrandMark: 'BrandMark', StudioMark: 'StudioMark' };
  if (name.endsWith('appearance')) return { useAppearance: () => ({ dark, accentColor: '#8e60fe' }) };
  if (name.endsWith('localProfile')) return { saveLocalProfile: async (email) => { profile = email; } };
  return originalLoad.call(this, name, parent, isMain);
};
require.extensions['.tsx'] = (module, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
  module._compile(output.outputText, filename);
};
const realNow = Date.now, realTimeout = global.setTimeout, realClear = global.clearTimeout;
Date.now = () => now;
global.setTimeout = (fn, delay) => { const timer = { fn, at: now + delay }; timers.push(timer); return timer; };
global.clearTimeout = (timer) => { timers = timers.filter((item) => item !== timer); };
function render(component, reset = false) {
  if (reset) { values = []; firstRender = true; }
  cursor = 0;
  const tree = component();
  firstRender = false;
  return tree;
}
function all(tree, predicate, result = []) {
  if (Array.isArray(tree)) { tree.forEach((item) => all(item, predicate, result)); return result; }
  if (!React.isValidElement(tree)) return result;
  if (predicate(tree)) result.push(tree);
  all(tree.props.children, predicate, result);
  return result;
}
function text(tree) {
  if (Array.isArray(tree)) return tree.map(text).join('');
  if (React.isValidElement(tree)) return text(tree.props.children);
  return typeof tree === 'string' ? tree : '';
}
function press(tree, label) {
  const node = all(tree, (item) => item.props.onPress && text(item).includes(label))[0];
  assert(node, `Missing action ${label}`);
  node.props.onPress();
}
async function main() {
  const { StartupScreen } = require('../components/StartupScreen.tsx');
  let tree = render(() => StartupScreen({ dark: true }), true);
  assert.equal(all(tree, (item) => item.type === 'ActivityIndicator').length, 0);
  assert.equal(all(tree, (item) => item.type === 'StudioMark')[0].props.dark, true);
  assert.equal(timers[0].at, 3000);
  now = 2999;
  tree = render(() => StartupScreen({ dark: false }));
  assert.equal(all(tree, (item) => item.type === 'ActivityIndicator').length, 0);
  assert.equal(all(tree, (item) => item.type === 'StudioMark')[0].props.dark, false);
  now = 3000; timers[0].fn();
  tree = render(() => StartupScreen({ dark: false }));
  assert.equal(all(tree, (item) => item.type === 'ActivityIndicator').length, 1);
  assert.match(text(tree), /Loading resources/);
  const LoginScreen = require('../design/LoginScreen.tsx').default;
  tree = render(LoginScreen, true);
  press(tree, 'Terms'); press(tree, 'Privacy Policy');
  assert.deepEqual(routes, ['/legal/terms', '/legal/privacy']);
  press(tree, 'Continue with Apple'); press(tree, 'Continue with Google');
  assert.equal(alerts.length, 2);
  press(tree, 'Continue with Email');
  tree = render(LoginScreen);
  const input = all(tree, (item) => item.type === 'TextInput')[0];
  input.props.onChangeText('test@example.com');
  tree = render(LoginScreen);
  press(tree, 'Continue');
  await Promise.resolve(); await Promise.resolve();
  assert.equal(profile, 'test@example.com');
  assert.equal(routes.at(-1), '/pages/home');
  console.log('Startup timing, theme and login navigation tests passed with mocked UI.');
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => {
  Date.now = realNow; global.setTimeout = realTimeout; global.clearTimeout = realClear;
});
