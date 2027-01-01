// What tags of an app on React Native can be told beside their look. Their types are too far to read, and tell of much more than a person wants to know.
import { calledThere } from './tags.js'

const text = (name) => ({ name, kind: 'text', optional: true, fallback: null })
const number = (name) => ({ name, kind: 'number', optional: true, fallback: null })
const flag = (name) => ({ name, kind: 'flag', optional: true, fallback: null })
const choice = (name, ...values) => ({ name, kind: 'choice', values, optional: true, fallback: values[0] })
/** The styles of a picture may say how it stands in its frame as well, so nothing tells how it does where its tag is silent. */
const inFrame = (name, ...values) => ({ ...choice(name, ...values), fallback: null })

const PRESSED = [flag('disabled'), text('accessibilityLabel')]
const OWN = {
  Text: [number('numberOfLines')],
  Image: [text('alt'), inFrame('resizeMode', 'cover', 'contain', 'stretch', 'center')],
  ImageBackground: [inFrame('resizeMode', 'cover', 'contain', 'stretch', 'center')],
  TextInput: [text('placeholder'), choice('keyboardType', 'default', 'email-address', 'number-pad', 'decimal-pad', 'phone-pad', 'url'), flag('secureTextEntry'), flag('multiline'), number('maxLength')],
  Button: [text('title'), flag('disabled')],
  Pressable: PRESSED,
  TouchableOpacity: PRESSED,
  TouchableHighlight: PRESSED,
  Switch: [flag('disabled')],
  ActivityIndicator: [choice('size', 'small', 'large')],
}
const EXPO = [text('alt'), inFrame('contentFit', 'cover', 'contain', 'fill')]
/** By the package that a tag comes from. */
const LIBRARIES = [
  [/^react-native(-web|-reanimated|-gesture-handler)?$/, OWN],
  [/^expo-image$/, { Image: EXPO, ImageBackground: EXPO.slice(1) }],
  [/^expo-router$/, { Link: [text('href')] }],
]

/** @returns {ReturnType<typeof text>[] | undefined} */
export function settingsFor(mod, tag) {
  const { from, name } = calledThere(mod, tag)
  return LIBRARIES.find(([source]) => source.test(from?.source))?.[1][name]
}
