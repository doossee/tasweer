// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// Pages of the web in an app, for the plugin `webview_flutter`. Here such a page is a drawing, and the app hears that it has come, for it to go on
// as it does on a phone. The file is there only when the app has that plugin.
import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

import 'views.dart';

class Pages extends WebViewPlatform {
  static void registerWith() => WebViewPlatform.instance = Pages();

  @override
  PlatformWebViewController createPlatformWebViewController(PlatformWebViewControllerCreationParams params) => _Controller(params);
  @override
  PlatformWebViewWidget createPlatformWebViewWidget(PlatformWebViewWidgetCreationParams params) => _Widget(params);
  @override
  PlatformNavigationDelegate createPlatformNavigationDelegate(PlatformNavigationDelegateCreationParams params) => _Ear(params);
  @override
  PlatformWebViewCookieManager createPlatformCookieManager(PlatformWebViewCookieManagerCreationParams params) => _Cookies(params);
}

class _Controller extends PlatformWebViewController {
  _Controller(super.params) : super.implementation();

  _Ear? _ear;
  final ValueNotifier<String> address = ValueNotifier<String>('about:blank');

  Future<void> _open(String next) async {
    address.value = next;
    Timer.run(() {
      _ear?._started?.call(next);
      _ear?._progress?.call(100);
      _ear?._finished?.call(next);
    });
  }

  @override
  Future<void> loadRequest(LoadRequestParams params) => _open('${params.uri}');
  @override
  Future<void> loadHtmlString(String html, {String? baseUrl}) => _open(baseUrl ?? 'about:blank');
  @override
  Future<void> loadFile(String absoluteFilePath) => _open('file://$absoluteFilePath');
  @override
  Future<void> loadFlutterAsset(String key) => _open('file:///$key');
  @override
  Future<void> reload() => _open(address.value);
  @override
  Future<String?> currentUrl() async => address.value;
  @override
  Future<String?> getTitle() async => '';
  @override
  Future<void> setPlatformNavigationDelegate(covariant _Ear handler) async => _ear = handler;
  @override
  Future<Object> runJavaScriptReturningResult(String javaScript) async => '';
  @override
  Future<Offset> getScrollPosition() async => Offset.zero;
}

class _Widget extends PlatformWebViewWidget {
  _Widget(super.params) : super.implementation();

  @override
  Widget build(BuildContext context) {
    final PlatformWebViewController controller = params.controller;
    return controller is _Controller ? ValueListenableBuilder<String>(valueListenable: controller.address, builder: (BuildContext _, String address, Widget? _) => pageOf(address)) : pageOf('');
  }
}

/// Hears what happens to a page.
class _Ear extends PlatformNavigationDelegate {
  _Ear(super.params) : super.implementation();

  PageEventCallback? _started;
  PageEventCallback? _finished;
  ProgressCallback? _progress;

  @override
  Future<void> setOnPageStarted(PageEventCallback onPageStarted) async => _started = onPageStarted;
  @override
  Future<void> setOnPageFinished(PageEventCallback onPageFinished) async => _finished = onPageFinished;
  @override
  Future<void> setOnProgress(ProgressCallback onProgress) async => _progress = onProgress;
}

class _Cookies extends PlatformWebViewCookieManager {
  _Cookies(super.params) : super.implementation();

  @override
  Future<bool> clearCookies() async => false;
  @override
  Future<void> setCookie(WebViewCookie cookie) async {}
}
