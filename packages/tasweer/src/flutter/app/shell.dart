// Written by Tasweer for the time that the app is open in it. Nothing of this is in the project itself.
//
// A box around a widget that the code does not have yet, for as long as somebody tries it on. See shell.js for how a render box comes to answer for
// it. What is said here is what a `Container` does, and that is what the code is going to have.
import 'dart:js_interop';
import 'dart:math' as math;

import 'package:flutter/rendering.dart';

typedef _Any = ExternalDartReference<Object>;

@JS('tasweerShell')
external _Shells? get _shells;

extension type _Shells._(JSObject _) implements JSObject {
  external _Inner? put(_Any box, JSObject hand);
  external void take(_Any box);
}

/// The render box itself, without what is around it.
extension type _Inner._(JSObject _) implements JSObject {
  external _Any layout(_Any room);
  external void paint(_Any context, _Any at);
  external _Any dry(_Any room);
  external double? dryLine(_Any room, _Any line);
  external double? line(_Any line);
  external double least(String name, double extent);
}

/// What others ask of the render box.
@JSExport()
class _Hand {
  _Hand(this._shell);
  final Shell _shell;

  _Any layout(_Any room) => _shell._layout(room.toDartObject as BoxConstraints).toExternalReference;
  void paint(_Any context, _Any at) => _shell._paint(context.toDartObject as PaintingContext, at.toDartObject as Offset);
  void move(_Any matrix) => (matrix.toDartObject as Matrix4).multiply(Matrix4.translationValues(_shell._at.dx, _shell._at.dy, 0));
  _Any dry(_Any room) => _shell._lay(room.toDartObject as BoxConstraints, _shell._dry).$1.toExternalReference;
  double? dryLine(_Any room, _Any line) => _shell._dryLine(room.toDartObject as BoxConstraints, line);
  double? line(_Any line) => switch (_shell._inner!.line(line)) {
    null => null,
    final double at => at + _shell._at.dy,
  };
  double least(String name, double extent) => _shell._least(name, extent);
}

/// How the new box looks.
class ShellLook {
  const ShellLook({this.margin = EdgeInsets.zero, this.padding = EdgeInsets.zero, this.size, this.ground, this.spot, this.corners, this.opacity = 1});
  final EdgeInsets margin;
  final EdgeInsets padding;
  final BoxConstraints? size;
  final Decoration? ground;

  /// Where the widget stands in it. The box is as large as what is in it all the same, where nothing says how large it is.
  final Alignment? spot;

  /// What is cut off at the corners.
  final BorderRadius? corners;
  final double opacity;

  @override
  bool operator ==(Object other) =>
      other is ShellLook &&
      other.margin == margin &&
      other.padding == padding &&
      other.size == size &&
      other.ground == ground &&
      other.spot == spot &&
      other.corners == corners &&
      other.opacity == opacity;

  @override
  int get hashCode => Object.hash(margin, padding, size, ground, spot, corners, opacity);
}

class Shell {
  Shell._(this.box);
  final RenderBox box;
  _Inner? _inner;
  ShellLook _look = const ShellLook();
  BoxPainter? _painter;
  Offset _at = Offset.zero;

  /// Where the new box is, from where the render box begins for others. Null until it has a size.
  Rect? frame;

  /// What stands around it has left it so much room.
  BoxConstraints? around;

  /// Null where a render box cannot answer for more than itself.
  static Shell? of(RenderBox box) {
    final Shell shell = Shell._(box);
    shell._inner = _shells?.put(box.toExternalReference, createJSInteropWrapper(_Hand(shell)));
    return shell._inner == null ? null : shell;
  }

  void wear(ShellLook look) {
    if (look == _look) return;
    if (look.ground != _look.ground) _forget();
    _look = look;
    _again();
  }

  /// The widget is alone again.
  void leave() {
    _shells?.take(box.toExternalReference);
    _forget();
    _again();
  }

  void _forget() {
    _painter?.dispose();
    _painter = null;
  }

  void _again() {
    if (!box.attached) return;
    box
      ..markNeedsLayout()
      ..markNeedsPaint();
    box.parent?.markNeedsLayout();
  }

  EdgeInsets get _padding => _look.padding + (_look.ground?.padding.resolve(TextDirection.ltr) ?? EdgeInsets.zero);

  /// How large everything is together, and where in there the new box and the widget are.
  (Size, Rect, Offset) _lay(BoxConstraints around, Size Function(BoxConstraints room) inside) {
    final BoxConstraints free = around.deflate(_look.margin);
    final BoxConstraints room = _look.size?.enforce(free) ?? free;
    final BoxConstraints held = room.deflate(_padding);
    final Size size = inside(_look.spot == null ? held : held.loosen());
    final Size whole = room.constrain(_padding.inflateSize(size));
    final Size left = _padding.deflateSize(whole);
    final Offset rest = _look.spot?.alongSize(Size(left.width - size.width, left.height - size.height)) ?? Offset.zero;
    final Rect frame = _look.margin.topLeft & whole;
    return (around.constrain(_look.margin.inflateSize(whole)), frame, frame.topLeft + _padding.topLeft + rest);
  }

  Size _layout(BoxConstraints room) {
    around = room;
    final (Size whole, Rect place, Offset at) = _lay(room, (BoxConstraints held) => _inner!.layout(held.toExternalReference).toDartObject as Size);
    frame = place;
    _at = at;
    return whole;
  }

  Size _dry(BoxConstraints held) => _inner!.dry(held.toExternalReference).toDartObject as Size;
  double? _dryLine(BoxConstraints room, _Any line) {
    BoxConstraints held = room;
    final (_, _, Offset at) = _lay(room, (BoxConstraints inner) => _dry(held = inner));
    final double? found = _inner!.dryLine(held.toExternalReference, line);
    return found == null ? null : found + at.dy;
  }

  double _least(String name, double extent) {
    final bool isWidth = name.endsWith('Width');
    final EdgeInsets all = _look.margin + _padding;
    final double own = _inner!.least(name, math.max(0, extent - (isWidth ? all.vertical : all.horizontal))) + (isWidth ? _padding.horizontal : _padding.vertical);
    final BoxConstraints? size = _look.size;
    // One that takes all the room that there is asks for no more than what is in it.
    final double asked = switch (isWidth) {
      true => size == null || size.hasInfiniteWidth ? own : size.constrainWidth(own),
      false => size == null || size.hasInfiniteHeight ? own : size.constrainHeight(own),
    };
    return asked + (isWidth ? _look.margin.horizontal : _look.margin.vertical);
  }

  void _paint(PaintingContext context, Offset offset) {
    PaintingContextCallback paint = (PaintingContext context, Offset offset) {
      final Decoration? ground = _look.ground;
      final Rect place = frame!.shift(offset);
      if (ground != null) (_painter ??= ground.createBoxPainter(box.markNeedsPaint)).paint(context.canvas, place.topLeft, ImageConfiguration(size: place.size));
      _inner!.paint(context.toExternalReference, (offset + _at).toExternalReference);
    };
    if (_look.corners case final BorderRadius corners) {
      final PaintingContextCallback inside = paint;
      paint = (PaintingContext context, Offset offset) => context.pushClipRRect(box.needsCompositing, offset, frame!, corners.toRRect(frame!), inside);
    }
    if (_look.opacity < 1) {
      final PaintingContextCallback inside = paint;
      final int alpha = (_look.opacity * 255).round();
      paint = (PaintingContext context, Offset offset) {
        if (box.needsCompositing) {
          context.pushOpacity(offset, alpha, inside);
          return;
        }
        context.canvas.saveLayer(null, Paint()..color = Color.fromARGB(alpha, 0, 0, 0));
        inside(context, offset);
        context.canvas.restore();
      };
    }
    paint(context, offset);
  }
}
