// Which tags of an app on React Native a style can be given to, and by which attributes.

/** Tags of a library that take a style, by the package that they come from. Of whatever is not named here nobody knows whether it does. */
const TAKERS = [
  [/^react-native(-web)?$/, /^(?!(Button|Modal|StatusBar|RefreshControl|InputAccessoryView|Touchable(WithoutFeedback|NativeFeedback))$)[A-Z]/],
  [/^react-native-reanimated$/, /^(View|Text|Image|ScrollView|FlatList)$/],
  [/^react-native-safe-area-context$/, /^SafeAreaView$/],
  [/^react-native-gesture-handler$/, /^(ScrollView|FlatList|Pressable|TextInput|Switch|Text|Touchable(Opacity|Highlight)|\w*Button|GestureHandlerRootView)$/],
  [/^react-native-keyboard-(controller|aware-scroll-view)$/, /^(KeyboardAwareScrollView|KeyboardAwareFlatList|KeyboardAvoidingView|KeyboardStickyView)$/],
  [/^react-native-(svg|webview|maps|fast-image)$/, /^(default|Svg|WebView|MapView|FastImage)$/],
  [/^@shopify\/flash-list$/, /^FlashList$/],
  [/^expo-router$/, /^Link$/],
  [/^expo-(image|blur|linear-gradient|glass-effect|symbols|video|camera|checkbox)$/, /^(default|Image(Background)?|BlurView|LinearGradient|GlassView|GlassContainer|SymbolView|VideoView|CameraView|Checkbox)$/],
  [/^@expo\/vector-icons(\/|$)|^react-native-vector-icons\//, /./],
]
/** Such ones hold what is in them in a box of its own, and that has a style too. */
const SCROLLS = /(ScrollView|List)$/

/**
 * The attributes of a tag that take a style. None where that is not known.
 * @param {ReturnType<typeof import('../parse.js').parseModule>} mod
 */
export function dressesOf({ imports }, tag) {
  const [root, ...rest] = tag.split('.')
  const from = imports.find(({ local }) => local === root)
  const name = rest.at(-1) ?? from?.imported
  if (!from || !TAKERS.some(([source, names]) => source.test(from.source) && names.test(name))) return []
  return SCROLLS.test(name) ? ['style', 'contentContainerStyle'] : ['style']
}
