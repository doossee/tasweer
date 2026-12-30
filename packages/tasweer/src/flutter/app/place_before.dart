import 'package:flutter/widgets.dart';

final _delegate = InspectorSerializationDelegate(service: WidgetInspectorService.instance);

/// Where the code has made a widget: the address of the file, the line and the column. Only the inspector of an older Flutter knows that.
(String, int, int)? placeOf(Widget widget) {
  final Object? at = _delegate.additionalNodeProperties(widget.toDiagnosticsNode())['creationLocation'];
  return at is Map ? (at['file']! as String, at['line']! as int, at['column']! as int) : null;
}
