// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// What a phone knows, by the names of the channels that plugins ask on. Its owner has agreed to everything, has bought nothing, and is in the town that the clock of the computer goes by.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import 'bases.dart';
import 'views.dart';

/// The town that the clock of the computer goes by. The app takes it for the place that it is in.
typedef Town = ({String name, String country, double latitude, double longitude});
typedef Answer = FutureOr<Object?> Function(dynamic told);

/// Something that a phone tells an app by itself. The app hears it once it has got its answer.
Null _send(String channel, ByteData said) {
  Timer.run(() => ui.channelBuffers.push(channel, said, (ByteData? _) {}));
}

Null _tell(String channel, Object? event) => _send(channel, const StandardMethodCodec().encodeSuccessEnvelope(event));
Null callApp(String channel, String name, Object? told) => _send(channel, const StandardMethodCodec().encodeMethodCall(MethodCall(name, told)));

class Known {
  Known(this.town);
  final Town town;

  /// By the names of channels, and then by what an app asks there.
  late final Map<String, Map<String, Answer>> all = <String, Map<String, Answer>>{
    'plugins.flutter.io/path_provider': <String, Answer>{for (final MapEntry<String, String>(:String key, :String value) in _folders.entries) key: (_) => key.endsWith('Directories') ? <String>[_folder(value)] : _folder(value)},
    'flutter.baseflow.com/permissions/methods': <String, Answer>{
      'checkPermissionStatus': (_) => 1,
      'checkServiceStatus': (_) => 1,
      'requestPermissions': (dynamic all) => <Object?, int>{for (final Object? one in all as List<Object?>) one: 1},
    },
    for (final String name in <String>['', '_apple', '_android']) ...<String, Map<String, Answer>>{
      'flutter.baseflow.com/geolocator$name': <String, Answer>{
        for (final String asked in <String>['checkPermission', 'requestPermission']) asked: (_) => 2,
        for (final String asked in <String>['getLocationAccuracy', 'requestTemporaryFullAccuracy']) asked: (_) => 1,
        for (final String asked in <String>['getLastKnownPosition', 'getCurrentPosition']) asked: (_) => _here,
        'isLocationServiceEnabled': (_) => true,
      },
      'flutter.baseflow.com/geolocator_updates$name': <String, Answer>{'listen': (_) => _tell('flutter.baseflow.com/geolocator_updates$name', _here)},
    },
    'flutter.baseflow.com/geocoding': <String, Answer>{
      for (final String asked in <String>['placemarkFromCoordinates', 'placemarkFromAddress']) asked: (_) => <Object>[_address],
      'locationFromAddress': (_) => <Object>[_here],
      'isPresent': (_) => true,
    },
    'lyokone/location': <String, Answer>{
      for (final String asked in <String>['hasPermission', 'requestPermission', 'serviceEnabled', 'requestService', 'changeSettings']) asked: (_) => 1,
      'enableBackgroundMode': (dynamic told) => (told as Map<Object?, Object?>)['enable'] == true ? 1 : 0,
      'isBackgroundModeEnabled': (_) => 0,
      'getLocation': (_) => _here,
    },
    'lyokone/locationstream': <String, Answer>{'listen': (_) => _tell('lyokone/locationstream', _here)},
    for (final String name in <String>['dev.fluttercommunity.plus', 'plugins.flutter.io'])
      '$name/device_info': <String, Answer>{for (final String asked in <String>['getDeviceInfo', 'getIosDeviceInfo', 'getAndroidDeviceInfo']) asked: (_) => _device},
    'app_tracking_transparency': <String, Answer>{
      for (final String asked in <String>['getTrackingAuthorizationStatus', 'requestTrackingAuthorization']) asked: (_) => 3,
      'getAdvertisingIdentifier': (_) => '00000000-0000-0000-0000-000000000000',
    },
    'plugins.flutter.io/local_auth': <String, Answer>{
      for (final String asked in <String>['authenticate', 'isDeviceSupported', 'stopAuthentication']) asked: (_) => true,
      'getAvailableBiometrics': (_) => <String>[defaultTargetPlatform == TargetPlatform.iOS ? 'face' : 'fingerprint'],
    },
    'dexterous.com/flutter/local_notifications': <String, Answer>{
      for (final String asked in <String>[
        'initialize', 'areNotificationsEnabled', 'canScheduleExactNotifications', 'canPostPromotedNotifications', 'hasNotificationPolicyAccess', 'openAppNotificationSettings', 'requestPermissions',
        for (final String what in <String>['Notifications', 'ExactAlarms', 'FullScreenIntent']) 'request${what}Permission', 'requestNotificationPolicyAccess', //
      ])
        asked: (_) => true,
      'checkPermissions': (_) => <String, bool>{for (final String name in <String>['isEnabled', 'isSoundEnabled', 'isAlertEnabled', 'isBadgeEnabled']) name: true},
      'getNotificationAppLaunchDetails': (_) => <String, Object?>{'notificationLaunchedApp': false},
    },
    for (final String name in <String>['notifications', 'pushsubscription', 'location'])
      'OneSignal#$name': <String, Answer>{
        for (final String asked in <String>['permission', 'requestPermission', 'registerForProvisionalAuthorization', 'pushSubscriptionOptedIn']) 'OneSignal#$asked': (_) => true,
        'OneSignal#permissionNative': (_) => 2,
      },
    'flutter_display_mode': <String, Answer>{
      'getSupportedModes': (_) => <Object>[_screen],
      for (final String asked in <String>['getActiveMode', 'getPreferredMode']) asked: (_) => _screen,
    },
    'de.ffuf.in_app_update/methods': <String, Answer>{
      'checkForUpdate': (_) => <String, Object?>{'updateAvailability': 1, 'immediateAllowed': false, 'flexibleAllowed': false, 'installStatus': 0, 'packageName': '', 'updatePriority': 0},
    },
    'flutter_contacts': <String, Answer>{
      for (final String asked in <String>['permissions.check', 'permissions.request']) asked: (_) => 'granted',
    },
    // The app goes on by itself, so what works in the background is only said to.
    'flutter_foreground_task/methods': <String, Answer>{
      'startService': (_) => _set(() => _isServing = true),
      'stopService': (_) => _set(() => _isServing = false),
      'isRunningService': (_) => _isServing,
      for (final String asked in <String>['checkNotificationPermission', 'requestNotificationPermission']) asked: (_) => 0,
      for (final String asked in <String>['attachedActivity', 'isAppOnForeground', 'isIgnoringBatteryOptimizations', 'canScheduleExactAlarms', 'canDrawOverlays']) asked: (_) => true,
    },
    'dev.fluttercommunity.plus/android_alarm_manager': <String, Answer>{for (final String asked in <String>['AlarmService.start', 'Alarm.oneShotAt', 'Alarm.periodic', 'Alarm.cancel']) asked: (_) => true},
    for (final String name in <String>['com.tekartik.sqflite', 'com.davidmartos96.sqflite_sqlcipher'])
      name: <String, Answer>{
        for (final String asked in <String>[
          'openDatabase', 'closeDatabase', 'deleteDatabase', 'databaseExists', 'getDatabasesPath', 'readDatabaseBytes', 'writeDatabaseBytes', //
          'execute', 'insert', 'update', 'query', 'queryCursorNext', 'batch', 'debug', 'getPlatformVersion',
        ])
          asked: (dynamic told) => askBase(name, asked, told),
      },
    'open_file': <String, Answer>{'open_file': (_) => '{"type":0,"message":"done"}'},
    'com.fluttercandies/photo_manager': <String, Answer>{
      for (final String asked in <String>['requestPermissionExtend', 'getPermissionState']) asked: (_) => 3,
      for (final String asked in <String>['getAssetPathList', 'getAssetListPaged', 'getAssetListRange', 'fetchPathProperties']) asked: (_) => <String, Object>{'data': const <Object>[]},
      for (final String asked in <String>['getAssetCount', 'getAssetCountFromPath']) asked: (_) => 0,
      for (final String asked in <String>['forceOldApi', 'ignorePermissionCheck', 'clearFileCache', 'releaseMemoryCache', 'notify']) asked: (_) => null,
    },
    'flutter_image_compress': <String, Answer>{
      'compressWithList': (dynamic told) => (told as List<Object?>)[0],
      'compressWithFile': (dynamic told) => File((told as List<Object?>)[0]! as String).readAsBytes(),
      'compressWithFileAndGetFile': (dynamic told) async => (await File((told as List<Object?>)[0]! as String).copy(told[4]! as String)).path,
    },
    'plugins.hunghd.vn/image_cropper': <String, Answer>{'cropImage': (dynamic told) => (told as Map<Object?, Object?>)['source_path']},
    'video_compress': <String, Answer>{
      for (final String asked in <String>['getMediaInfo', 'compressVideo'])
        asked: (dynamic told) async {
          final String path = (told as Map<Object?, Object?>)['path']! as String;
          return jsonEncode(<String, Object>{'path': path, 'title': '', 'author': '', 'width': 1080, 'height': 1920, 'orientation': 0, 'filesize': await File(path).length(), 'duration': 5000, 'isCancel': false});
        },
      'getFileThumbnail': (_) => _photo(),
      'getByteThumbnail': (_) async => File(await _photo()).readAsBytes(),
    },
    'plugins.justsoft.xyz/video_thumbnail': <String, Answer>{'file': (_) => _photo(), 'data': (_) async => File(await _photo()).readAsBytes()},
    'github.com/aaassseee/screen_brightness': <String, Answer>{
      for (final String asked in <String>['setSystemScreenBrightness', 'setApplicationScreenBrightness', 'setScreenBrightness']) asked: (dynamic told) => _set(() => _brightness = (told as Map<Object?, Object?>)['brightness']! as double),
      for (final String asked in <String>['getSystemScreenBrightness', 'getApplicationScreenBrightness', 'getScreenBrightness']) asked: (_) => _brightness,
    },
    'com.svprdga.torchlight/main': <String, Answer>{'torch_available': (_) => true},
    for (final String name in <String>['safe_device', 'jailbreak_root_detection']) name: <String, Answer>{'isRealDevice': (_) => true},
    'flutter_jailbreak_detection': <String, Answer>{for (final String asked in <String>['jailbroken', 'developerMode']) asked: (_) => false},
    'flutter_udid': <String, Answer>{'getUDID': (_) => _device['identifierForVendor']},
    // Bluetooth is on, and nothing is near.
    'flutter_blue_plus/methods': <String, Answer>{
      'isSupported': (_) => true,
      for (final String asked in <String>['flutterRestart', 'connectedCount']) asked: (_) => 0,
      'getAdapterState': (_) => const <String, Object>{'adapter_state': 4},
      for (final String asked in <String>['getSystemDevices', 'getBondedDevices']) asked: (_) => const <String, Object>{'devices': <Object>[]},
      'getPhySupport': (_) => const <String, Object>{'le_2M': true, 'le_coded': true},
    },
    // What it has looked at has nothing in it. This is for all of these recognisers, by what each is asked.
    'google_mlkit': <String, Answer>{
      for (final String what in <String>['BarcodeScanner', 'DigitalInkRecognizer', 'FaceDetector', 'FaceMeshDetector', 'ImageLabelDetector', 'ObjectDetector', 'PoseDetector']) 'vision#start$what': (_) => const <Object>[],
      'nlp#startEntityExtractor': (_) => const <Object>[],
      'vision#startTextRecognizer': (_) => const <String, Object>{'text': '', 'blocks': <Object>[]},
      'vision#startDocumentScanner': (_) => const <String, Object>{},
      'nlp#startLanguageIdentifier': (dynamic told) => (told as Map<Object?, Object?>)['possibleLanguages'] == true ? const <Object>[] : 'und',
      'nlp#startLanguageTranslator': (dynamic told) => (told as Map<Object?, Object?>)['text'],
      'nlp#startSmartReply': (_) => const <String, Object>{'status': 2, 'suggestions': <Object>[]},
      for (final String what in <String>['nlp#manageEntityExtraction', 'nlp#manageLanguageModel', 'vision#manageInk', 'vision#manageFirebase']) '${what}Models': (dynamic told) => (told as Map<Object?, Object?>)['task'] == 'check' ? true : 'success',
    },
    // The person has closed the window for it.
    'flutter_barcode_scanner': <String, Answer>{'scanBarcode': (_) => '-1'},
    'dev.fluttercommunity.plus/share': <String, Answer>{for (final String asked in <String>['share', 'shareUri', 'shareWithResult', 'shareFiles', 'shareFilesWithResult']) asked: (_) => ''},
    'PonnamKarthik/fluttertoast': <String, Answer>{'showToast': (dynamic told) => sayBriefly(told as Map<Object?, Object?>), 'cancel': (_) => sayBriefly(null)},
    'vn.hunghd/downloader': <String, Answer>{'enqueue': (_) => 'task-${++_calls}', for (final String asked in <String>['loadTasks', 'loadTasksWithRawQuery']) asked: (_) => const <Object>[]},
    // A walk of the day, and the north.
    'step_count': <String, Answer>{'listen': (_) => _tell('step_count', _steps)},
    'step_detection': <String, Answer>{'listen': (_) => _tell('step_detection', 0)},
    'hemanthraj/flutter_compass': <String, Answer>{'listen': (_) => _tell('hemanthraj/flutter_compass', <double>[0, 0, 15])},
    'flutter_health': <String, Answer>{
      for (final String asked in <String>['hasPermissions', 'requestAuthorization']) asked: (_) => true,
      'getHealthConnectSdkStatus': (_) => 3,
      'getTotalStepsInInterval': (_) => _steps,
      for (final String asked in <String>['getData', 'getIntervalData', 'getAggregateData']) asked: (_) => const <Object>[],
    },
    // Nobody pays here: the app sees that it can be done, and then that the person has closed the window for it.
    'plugins.flutter.io/pay': <String, Answer>{'userCanPay': (_) => true},
    'razorpay_flutter': <String, Answer>{'open': (_) => <String, Object>{'type': 1, 'data': <String, Object>{'code': 2, 'message': 'Payment cancelled'}}},
    'flutter_branch_sdk/message': <String, Answer>{
      for (final String asked in <String>['getShortUrl', 'showShareSheet']) asked: (_) => <String, Object>{'success': true, 'url': 'https://example.app.link/0'},
      for (final String asked in <String>['getLastAttributedTouchData', 'getQRCode']) asked: (_) => <String, Object>{'success': false, 'errorCode': '-1', 'errorMessage': ''},
      for (final String asked in <String>['requestTrackingAuthorization', 'getTrackingAuthorizationStatus']) asked: (_) => 3,
    },
    // Nothing is heard here. What is recorded is a second of silence.
    'com.llfbandit.record/messages': <String, Answer>{
      for (final String asked in <String>['start', 'startStream']) asked: (dynamic told) => _set(() => _recorded = (told as Map<Object?, Object?>)['path'] as String? ?? ''),
      'isRecording': (_) => _recorded != null,
      'stop': (_) => _silence(),
      'cancel': (_) => _set(() => _recorded = null),
      'getAmplitude': (_) => <String, double>{'current': -24, 'max': -12},
      'isEncoderSupported': (_) => true,
      'listInputDevices': (_) => const <Object>[],
    },
    for (final String kind in <String>['Player', 'Recorder'])
      'xyz.canardoux.flutter_sound_${kind.toLowerCase()}': <String, Answer>{
        for (final String does in <String>['open', 'start', 'feed', 'pause', 'resume', 'stop'])
          '$does$kind': (dynamic told) async {
            // In one of them a pause comes before the sound itself, and in the other after it.
            final int state = does == 'start' || does == 'resume' ? (kind == 'Player' ? 1 : 2) : (does == 'pause' ? (kind == 'Player' ? 2 : 1) : 0);
            if (does == 'start' && kind == 'Recorder') _recorded = (told as Map<Object?, Object?>)['path'] as String? ?? '';
            callApp('xyz.canardoux.flutter_sound_${kind.toLowerCase()}', '$does${kind}Completed', <String, Object?>{
              'slotNo': (told as Map<Object?, Object?>)['slotNo'], 'state': state, 'success': true, 'duration': 0, 'arg': does == 'stop' && kind == 'Recorder' ? await _silence() : null, //
            });
            return state;
          },
        for (final String asked in <String>['isDecoderSupported', 'isEncoderSupported']) asked: (_) => true,
      },
    // A call that waits for the other side. The camera shows what [camera] is shown as.
    'FlutterWebRTC.Method': <String, Answer>{
      'createVideoRenderer': (_) => <String, int>{'textureId': camera + ++_calls},
      'videoRendererSetSrcObject': (dynamic told) {
        final (Object? id, Object? stream) = ((told as Map<Object?, Object?>)['textureId'], told['streamId']);
        if (stream == null || stream == '') return null;
        _tell('FlutterWebRTC/Texture$id', <String, Object?>{'event': 'didTextureChangeVideoSize', 'id': id, 'width': 720.0, 'height': 1280.0});
        return _tell('FlutterWebRTC/Texture$id', <String, Object?>{'event': 'didFirstFrameRendered', 'id': id});
      },
      'getUserMedia': (dynamic told) => _stream((told as Map<Object?, Object?>)['constraints']),
      'getDisplayMedia': (dynamic told) => _stream((told as Map<Object?, Object?>)['constraints']),
      'createLocalMediaStream': (_) => <String, String>{'streamId': 'stream${++_calls}'},
      'mediaStreamGetTracks': (_) => <String, Object>{'audioTracks': const <Object>[], 'videoTracks': const <Object>[]},
      'createPeerConnection': (_) => <String, String>{'peerConnectionId': 'call${++_calls}'},
      for (final (String asked, String type) in <(String, String)>[('createOffer', 'offer'), ('getLocalDescription', 'offer'), ('createAnswer', 'answer'), ('getRemoteDescription', 'answer')])
        asked: (_) => <String, String>{'sdp': 'v=0\r\n', 'type': type},
      for (final String asked in <String>['addTrack', 'addTransceiver'])
        asked: (_) => asked == 'addTrack' ? _sender : <String, Object>{'transceiverId': 'way${++_calls}', 'mid': '0', 'direction': 'sendrecv', 'sender': _sender, 'receiver': <String, Object?>{'receiverId': 'in${++_calls}', 'track': _track('video'), 'rtpParameters': _way}},
      for (final (String asked, String what) in <(String, String)>[('getSenders', 'senders'), ('getReceivers', 'receivers'), ('getTransceivers', 'transceivers'), ('getStats', 'stats')])
        asked: (_) => <String, Object>{what: const <Object>[]},
      'getSources': (_) => <String, Object>{
        'sources': <Object>[for (final (String kind, String name) in <(String, String)>[('videoinput', 'front'), ('videoinput', 'back'), ('audioinput', 'microphone')]) <String, String>{'deviceId': name, 'groupId': '', 'kind': kind, 'label': name}],
      },
      'createDataChannel': (_) => <String, Object>{'id': ++_calls, 'flutterId': 'channel$_calls'},
      for (final String asked in <String>['getSignalingState', 'getIceGatheringState', 'getIceConnectionState', 'getConnectionState']) asked: (_) => <String, String>{'state': asked == 'getSignalingState' ? 'stable' : 'new'},
      'mediaStreamTrackSwitchCamera': (_) => true,
    },
    'af-api': <String, Answer>{'executeRpc': (dynamic told) => '${(told as Map<Object?, Object?>)['method']}'.startsWith('is') ? true : null},
    'purchases_flutter': <String, Answer>{
      for (final String asked in <String>['getCustomerInfo', 'restorePurchases', 'logOut']) asked: (_) => _customer,
      'logIn': (_) => <String, Object?>{'customerInfo': _customer, 'created': false},
      'syncPurchasesForResult': (_) => <String, Object?>{'customerInfo': _customer},
      for (final String asked in <String>['getOfferings', 'syncAttributesAndOfferingsIfNeeded']) asked: (_) => <String, Object?>{'all': <String, Object?>{}, 'current': null},
      'getProductInfo': (_) => const <Object>[],
      'getAppUserID': (_) => _customer['originalAppUserId'],
      for (final String asked in <String>['isAnonymous', 'isConfigured', 'canMakePayments']) asked: (_) => true,
    },
    'plugins.flutter.io/camera': <String, Answer>{
      'availableCameras': (_) => <Object>[
        <String, Object>{'name': '0', 'lensFacing': 'back', 'sensorOrientation': 90},
        <String, Object>{'name': '1', 'lensFacing': 'front', 'sensorOrientation': 270},
      ],
      'create': (_) => <String, Object>{'cameraId': camera},
      'initialize': (dynamic told) => callApp('flutter.io/cameraPlugin/camera${(told as Map<Object?, Object?>)['cameraId']}', 'initialized', <String, Object>{
        'previewWidth': 1920.0, 'previewHeight': 1080.0, 'exposureMode': 'auto', 'exposurePointSupported': true, 'focusMode': 'auto', 'focusPointSupported': true, //
      }),
      'takePicture': (_) => _photo(),
      'stopVideoRecording': (_) => _photo(),
      'getMinZoomLevel': (_) => 1.0,
      'getMaxZoomLevel': (_) => 8.0,
      for (final String asked in <String>['getMinExposureOffset', 'getMaxExposureOffset', 'getExposureOffsetStepSize', 'setExposureOffset']) asked: (_) => 0.0,
    },
    'dev.steenbakker.mobile_scanner/scanner/method': <String, Answer>{
      'state': (_) => 1,
      'request': (_) => true,
      'start': (_) => <String, Object>{
        'textureId': camera, 'size': <String, double>{'width': 1080, 'height': 1920}, 'numberOfCameras': 2, 'currentTorchState': 0, 'torchable': true, 'cameraDirection': 1, //
        'initialDeviceOrientation': 'PORTRAIT_UP', 'naturalDeviceOrientation': 'PORTRAIT_UP', 'handlesCropAndRotation': true, 'sensorOrientation': 90,
      },
    },
    'plugins.flutter.io/google_mobile_ads': <String, Answer>{
      for (final String asked in <String>['loadBannerAd', 'loadAdManagerBannerAd', 'loadFluidAd', 'loadNativeAd'])
        asked: (dynamic told) => callApp('plugins.flutter.io/google_mobile_ads', 'onAdEvent', <String, Object?>{'adId': (told as Map<Object?, Object?>)['adId'], 'eventName': 'onAdLoaded'}),
      for (final String kind in <String>['', 'Large']) 'AdSize#get${kind}AnchoredAdaptiveBannerAdSize': (_) => 60,
    },
  };

  bool _isServing = false;
  double _brightness = 0.5;
  static const int _steps = 4820;
  int _calls = 0;
  static Null _set(void Function() does) {
    does();
  }

  /// Where the sound goes that is recorded now.
  String? _recorded;
  Future<String?> _silence() async {
    final String? path = _recorded;
    _recorded = null;
    if (path == null || path.isEmpty) return null;
    const int size = 8000;
    final ByteData sound = ByteData(44 + size);
    void put(int at, String word) => sound.buffer.asUint8List(at, 4).setAll(0, word.codeUnits);
    put(0, 'RIFF');
    sound.setUint32(4, 36 + size, Endian.little);
    put(8, 'WAVE');
    put(12, 'fmt ');
    for (final (int at, int value) in <(int, int)>[(16, 16), (24, size), (28, size), (40, size)]) {
      sound.setUint32(at, value, Endian.little);
    }
    for (final (int at, int value) in <(int, int)>[(20, 1), (22, 1), (32, 1), (34, 8)]) {
      sound.setUint16(at, value, Endian.little);
    }
    put(36, 'data');
    sound.buffer.asUint8List(44).fillRange(0, size, 128);
    final File file = File(path);
    await file.create(recursive: true);
    await file.writeAsBytes(sound.buffer.asUint8List());
    return path;
  }

  Map<String, Object> _track(String kind) => <String, Object>{'id': '$kind${++_calls}', 'label': kind, 'kind': kind, 'enabled': true, 'readyState': 'live', 'settings': <String, Object>{'facingMode': 'user'}};
  Map<String, Object> _stream(Object? wanted) => <String, Object>{
    'streamId': 'stream${++_calls}',
    for (final String kind in <String>['audio', 'video']) '${kind}Tracks': <Object>[if (wanted is Map<Object?, Object?> && wanted[kind] != null && wanted[kind] != false) _track(kind)],
  };
  static const Map<String, Object?> _way = <String, Object?>{
    'transactionId': '0', 'rtcp': <String, Object>{'cname': '', 'reducedSize': false}, 'headerExtensions': <Object>[], 'encodings': <Object>[], 'codecs': <Object>[], 'degradationPreference': 'balanced', //
  };
  Map<String, Object?> get _sender => <String, Object?>{'senderId': 'out${++_calls}', 'track': _track('video'), 'dtmfSender': null, 'rtpParameters': _way, 'ownsTrack': true};

  static const Map<String, String> _folders = <String, String>{
    'getTemporaryDirectory': 'cache', 'getApplicationCacheDirectory': 'cache', 'getExternalCacheDirectories': 'cache', 'getApplicationSupportDirectory': 'support', 'getLibraryDirectory': 'library', //
    'getApplicationDocumentsDirectory': 'documents', 'getStorageDirectory': 'storage', 'getExternalStorageDirectories': 'storage', 'getDownloadsDirectory': 'downloads',
  };
  static String _folder(String name) => (Directory('/phone/$name')..createSync(recursive: true)).path;

  /// The same for two plugins, each of which has names of its own.
  Map<String, Object?> get _here {
    final int now = DateTime.now().millisecondsSinceEpoch;
    return <String, Object?>{
      'latitude': town.latitude, 'longitude': town.longitude, 'accuracy': 5.0, 'altitude': 0.0, 'heading': 0.0, 'speed': 0.0, 'speed_accuracy': 0.0, //
      'timestamp': now, 'altitude_accuracy': 5.0, 'heading_accuracy': 0.0, 'is_mocked': false,
      'time': now, 'verticalAccuracy': 5.0, 'headingAccuracy': 0.0, 'isMock': 0, 'provider': 'gps', //
    };
  }

  Map<String, Object?> get _address => <String, Object?>{
    'name': town.name, 'locality': town.name, 'administrativeArea': town.name, 'isoCountryCode': town.country, 'country': town.country, //
    for (final String part in <String>['street', 'thoroughfare', 'subThoroughfare', 'subLocality', 'subAdministrativeArea', 'postalCode']) part: '',
  };

  /// What the plugin says of an iPhone and of a phone with Android, all in one.
  static final Map<String, Object?> _device = <String, Object?>{
    'name': 'iPhone', 'systemName': 'iOS', 'systemVersion': '18.2', 'localizedModel': 'iPhone', 'modelName': 'iPhone 16', 'identifierForVendor': 'A0E1C2D3-0000-4000-8000-000000000001', //
    'isiOSAppOnMac': false, 'isiOSAppOnVision': false,
    'utsname': <String, String>{'sysname': 'Darwin', 'nodename': 'iPhone', 'release': '24.2.0', 'version': 'Darwin Kernel Version 24.2.0', 'machine': 'iPhone17,3'},
    'model': defaultTargetPlatform == TargetPlatform.iOS ? 'iPhone' : 'Pixel 9', 'isPhysicalDevice': true, 'freeDiskSize': 64000000000, 'totalDiskSize': 128000000000, //
    'physicalRamSize': 8192, 'availableRamSize': 4096,
    'version': <String, Object?>{'baseOS': '', 'codename': 'REL', 'incremental': '12685102', 'previewSdkInt': 0, 'release': '15', 'sdkInt': 35, 'securityPatch': '2025-01-05'},
    for (final String name in <String>['board', 'device', 'hardware', 'product']) name: 'tokay', //
    'brand': 'google', 'manufacturer': 'Google', 'bootloader': 'ripcurrent', 'display': 'AP4A.250105.002', 'id': 'AP4A.250105.002', 'host': 'localhost', 'tags': 'release-keys', 'type': 'user', //
    'fingerprint': 'google/tokay/tokay:15/AP4A.250105.002/12685102:user/release-keys', 'serialNumber': 'unknown', 'time': 1735689600000, 'isLowRamDevice': false,
    'supportedAbis': <String>['arm64-v8a'], 'supported64BitAbis': <String>['arm64-v8a'], 'supported32BitAbis': <String>[], 'systemFeatures': <String>[], //
    'displayMetrics': <String, double>{'widthPx': 1080, 'heightPx': 2424, 'xDpi': 422, 'yDpi': 422},
  };
  static const Map<String, Object> _screen = <String, Object>{'id': 1, 'width': 1080, 'height': 2424, 'refreshRate': 120.0};

  /// Somebody who has bought nothing.
  static final Map<String, Object?> _customer = <String, Object?>{
    'entitlements': <String, Object?>{'all': <String, Object?>{}, 'active': <String, Object?>{}, 'verification': 'NOT_REQUESTED'}, //
    for (final String name in <String>['allPurchaseDates', 'allExpirationDates', 'subscriptionsByProductIdentifier']) name: <String, Object?>{},
    for (final String name in <String>['activeSubscriptions', 'allPurchasedProductIdentifiers', 'nonSubscriptionTransactions']) name: const <Object>[],
    'originalAppUserId': r'$RCAnonymousID:00000000000000000000000000000000',
    for (final String name in <String>['firstSeen', 'requestDate']) name: DateTime.now().toUtc().toIso8601String(),
  };

  /// The camera sees what [camera] is shown as. It comes as a file.
  static Future<String> _photo() async {
    final ByteData? bytes = await (await photo(const Size(900, 1200))).toByteData(format: ui.ImageByteFormat.png);
    final File file = File('/phone/cache/photo-${DateTime.now().microsecondsSinceEpoch}.png');
    await file.writeAsBytes(bytes!.buffer.asUint8List());
    return file.path;
  }
}
