// Which tags of an app on React Native a style can be given to, and by which attributes.
import { attrNode } from '../attrs.js'
import { isSet } from '../icons.js'
import { bare } from '../nodes.js'

/** Tags of a library that take a style, by the package that they come from. Of whatever is not named here nobody knows whether it does. */
const TAKERS = [
  [/^react-native(-web)?$/, /^(?!(Button|Modal|StatusBar|RefreshControl|InputAccessoryView|Touchable(WithoutFeedback|NativeFeedback))$)[A-Z]/],
  [/^react-native-reanimated$/, /^(View|Text|Image|ScrollView|FlatList)$/],
  [/^react-native-safe-area-context$/, /^SafeAreaView$/],
  [/^react-native-gesture-handler$/, /^(ScrollView|FlatList|Pressable|TextInput|Switch|Text|Touchable(Opacity|Highlight)|\w*Button|GestureHandlerRootView)$/],
  [/^react-native-keyboard-(controller|aware-scroll-view)$/, /^(KeyboardAwareScrollView|KeyboardAwareFlatList|KeyboardAvoidingView|KeyboardStickyView)$/],
  [/^(@d11\/)?react-native-(svg|webview|maps|fast-image)$/, /^(default|Svg|WebView|MapView|FastImage)$/],
  [/^@shopify\/flash-list$/, /^FlashList$/],
  [/^expo-router$/, /^Link$/],
  [/^expo-(image|blur|linear-gradient|glass-effect|symbols|video|camera|checkbox)$/, /^(default|Image(Background)?|BlurView|LinearGradient|GlassView|GlassContainer|SymbolView|VideoView|CameraView|Checkbox)$/],
  [/^@expo\/vector-icons$/, /./],
]
/** Such ones hold what is in them in a box of its own, and that has a style too. */
const SCROLLS = /(ScrollView|List)$/

/** Whoever gives its place to what is in it, `<Link asChild>`, lays its own look over that. So the style there has to be one object, and no list. */
export const isLaidOver = (mod, { parent }) => Boolean(mod.elements.get(parent) && attrNode(mod.elements.get(parent), 'asChild'))
/** Whether the style of a tag is lost on its way: what is laid over that way cannot be a function either. */
export const isLost = (mod, element, prop) => isLaidOver(mod, element) && /Function/.test(bare(attrNode(element, prop)?.value?.expression ?? {})?.type)

/** What a tag is called in the library that it comes from: `Animated.View` is a "View". */
export function calledThere({ imports }, tag) {
  const [root, ...rest] = tag.split('.')
  const from = imports.find(({ local }) => local === root)
  return { from, name: rest.at(-1) ?? from?.imported }
}
/** Tags that show a picture and hold nothing else. */
const PHOTOS = [[/^(react-native(-web|-reanimated)?|expo-image)$/, /^Image$/], [/^(@d11\/)?react-native-fast-image$/, /./]]
export const isPhoto = (mod, tag) => { const { from, name } = calledThere(mod, tag); return PHOTOS.some(([source, names]) => source.test(from?.source) && names.test(name)) }
/** Whether a tag keeps what is in it away from the edges of the screen: it adds to the room that its style says. */
export const isSafe = (mod, tag) => { const { from, name } = calledThere(mod, tag); return name === 'SafeAreaView' && /^react-native(-safe-area-context)?$/.test(from?.source) }

/**
 * The attributes of a tag that take a style. None where that is not known.
 * @param {ReturnType<typeof import('../parse.js').parseModule>} mod
 */
export function dressesOf(mod, tag) {
  const { from, name } = calledThere(mod, tag)
  if (!from || !(isSet(from.source) || TAKERS.some(([source, names]) => source.test(from.source) && names.test(name)))) return []
  return SCROLLS.test(name) ? ['style', 'contentContainerStyle'] : ['style']
}
