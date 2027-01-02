import 'dart:convert';

import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

/// What the code for the samples has, see ../sampled.js: some ways to make each of them, of which the first one that works is taken, and the ground that the pages of the app stand on.
typedef Made = ({Map<String, List<WidgetBuilder>> ways, Widget Function(BuildContext context, Color? paper, Widget child) ground});

/// Ticks for nobody: what moves by itself stands still in a sample.
class Still implements TickerProvider {
  const Still();

  @override
  Ticker createTicker(TickerCallback onTick) => Ticker(onTick)..muted = true;
}

/// A sample by itself, for the page to know it again.
class SampleCell extends StatefulWidget {
  const SampleCell(this.id, this.all, {super.key});
  final String id;
  final Samples all;

  @override
  State<SampleCell> createState() => _SampleState();
}

/// All of them together.
class SampleSheet extends StatelessWidget {
  const SampleSheet({required this.child, super.key});
  final Widget child;

  @override
  Widget build(BuildContext context) => child;
}

/// Words about them. They are no part of the app.
class SampleNote extends StatelessWidget {
  const SampleNote(this.words, {this.isHead = false, super.key});
  final String words;
  final bool isHead;

  @override
  Widget build(BuildContext context) {
    final Color ink = DefaultTextStyle.of(context).style.color ?? const Color(0xFF000000);
    return Text(
      words,
      textAlign: TextAlign.start,
      style: TextStyle(inherit: false, color: ink.withValues(alpha: 0.65), fontSize: 12, height: 16 / 12, fontWeight: isHead ? FontWeight.w600 : FontWeight.w400, fontFamily: 'Roboto'),
    );
  }
}

/// Shows all that a component can look like, over the page of the app and instead of it. The app makes the samples itself, so they have its theme, its language and whatever else is around its pages.
/// The page lives on under them, and is there again as soon as they are gone.
class Samples {
  Samples(this.made, this.version);
  final Made Function() made;

  /// The number of the code that runs now.
  final int Function() version;

  Map<String, dynamic>? _wanted;
  OverlayEntry? _sheet;
  final Set<_SampleState> _all = {};
  String? _told;

  /// Nobody waits for more of it: nothing is seen of these by themselves.
  static const String _lack = 'Не показать без данных';

  /// @param json what the page wants to see, or null when it wants to have its own back
  void show(String? json) {
    _wanted = json == null ? null : jsonDecode(json) as Map<String, dynamic>;
    _told = null;
    if (_wanted == null) return _leave();
    _sheet?.markNeedsBuild();
    try {
      SchedulerBinding.instance.ensureVisualUpdate();
    } catch (_) {
      // The app has not begun yet, and its first page comes with them.
    }
  }

  void _leave() {
    final OverlayEntry? sheet = _sheet;
    _sheet = null;
    if (sheet == null) return;
    if (sheet.mounted) sheet.remove();
    SchedulerBinding.instance.addPostFrameCallback((_) => sheet.dispose());
  }

  /// Where the pages of the app lie. An app may take its time to get there, and it may have another place for them later.
  void settle(Element root) {
    if (_wanted == null || (_sheet?.mounted ?? false)) return;
    OverlayState? pages;
    void look(Element e) {
      if (pages != null) return;
      if (e is StatefulElement && e.state is NavigatorState) pages = (e.state as NavigatorState).overlay;
      e.visitChildren(look);
    }

    look(root);
    if (pages == null || !pages!.mounted) return;
    _leave();
    final OverlayEntry sheet = OverlayEntry(opaque: true, builder: _build);
    _sheet = sheet;
    pages!.insert(sheet);
  }

  Widget _build(BuildContext context) {
    final Map<String, dynamic>? wanted = _wanted;
    if (wanted == null) return const SizedBox.shrink();
    final List<dynamic> rows = wanted['rows'] as List<dynamic>;
    List<dynamic> cellsOf(dynamic row) => (row as Map<String, dynamic>)['cells'] as List<dynamic>;
    final bool isLone = rows.length == 1 && cellsOf(rows.single).length == 1;
    final int? paper = wanted['paper'] as int?;
    final EdgeInsets edge = MediaQuery.maybePaddingOf(context) ?? EdgeInsets.zero;
    return made().ground(
      context,
      paper == null ? null : Color(paper),
      SampleSheet(
        child: ExcludeFocus(
          child: SingleChildScrollView(
            primary: false,
            padding: edge + const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final dynamic row in rows) ...[
                  if (!isLone) Padding(padding: const EdgeInsets.fromLTRB(12, 0, 12, 4), child: SampleNote((row as Map<String, dynamic>)['title'] as String, isHead: true)),
                  Padding(
                    padding: EdgeInsets.only(bottom: row == rows.last ? 0 : 32),
                    child: Wrap(
                      spacing: 4,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.end,
                      children: [for (final dynamic cell in cellsOf(row)) _cell(cell as Map<String, dynamic>, isLone)],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _cell(Map<String, dynamic> cell, bool isLone) {
    final String id = cell['id'] as String;
    return Padding(
      key: ValueKey<String>(id),
      padding: const EdgeInsets.all(12),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SampleCell(id, this),
          if (!isLone) Padding(padding: const EdgeInsets.only(top: 8), child: SampleNote(cell['label'] as String)),
        ],
      ),
    );
  }

  /// How wide the component is where it stands, when that is known and it takes all the room that it gets.
  double? get _width => (_wanted?['width'] as num?)?.toDouble();

  /// Whether something has gone wrong in one of the samples, and nowhere else. That is no fault of the app: the data here are made up.
  bool owns(FlutterErrorDetails details) {
    if (_RenderRoom.isTrying) return _RenderRoom.hasFailed = true;
    if (_all.isEmpty) return false;
    for (final DiagnosticsNode node in details.informationCollector?.call() ?? const <DiagnosticsNode>[]) {
      final Object? value = node is DiagnosticsDebugCreator ? node.value : null;
      if (value is! DebugCreator) continue;
      _SampleState? found;
      bool look(Element e) {
        if (e is StatefulElement && e.state is _SampleState) found = e.state as _SampleState;
        return found == null;
      }

      if (look(value.element)) value.element.visitAncestorElements(look);
      // What sticks out a little is there all the same.
      if (found != null && !details.exceptionAsString().contains('overflowed by')) found!._fail();
      if (found != null) return true;
    }
    return false;
  }

  /// What the page has to know of them, or null when that has not changed: those of which nothing is seen, because they lack something, or because they show themselves elsewhere.
  String? news() {
    if (_sheet == null || _all.isEmpty || _all.any((_SampleState one) => one._isOnWay)) return null;
    final String told = jsonEncode({
      'version': version(),
      'lacks': [for (final _SampleState one in _all) if (one._isLost) one.widget.id],
      'blanks': [for (final _SampleState one in _all) if (!one._isLost && one._isBlank) one.widget.id],
    });
    return told == _told ? null : _told = told;
  }
}

class _SampleState extends State<SampleCell> {
  final GlobalKey _room = GlobalKey();
  int _way = 0;
  Widget? _made;
  bool _isOnWay = true;

  /// Nothing is seen of it, whatever it is told.
  bool _isBlank = false;

  List<WidgetBuilder> get _ways => widget.all.made().ways[widget.id] ?? const [];
  bool get _isLost => _way >= _ways.length;

  @override
  void initState() {
    super.initState();
    widget.all._all.add(this);
  }

  @override
  void dispose() {
    widget.all._all.remove(this);
    super.dispose();
  }

  void _begin() {
    _way = 0;
    _made = null;
    _isBlank = false;
    _isOnWay = true;
  }

  /// There is other code.
  @override
  void reassemble() {
    super.reassemble();
    _begin();
  }

  @override
  void didUpdateWidget(SampleCell old) {
    super.didUpdateWidget(old);
    if (old.id != widget.id) _begin();
  }

  /// Another theme, or another language.
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _made = null;
  }

  bool _isGoing = false;

  /// Once the frame is over that it has failed in.
  void _next({required bool isBlank}) {
    if (_isGoing) return;
    _isGoing = _isOnWay = true;
    SchedulerBinding.instance.addPostFrameCallback((_) {
      _isGoing = false;
      if (!mounted) return;
      setState(() {
        final bool isLast = _way + 1 >= _ways.length;
        // One of which nothing is seen is not lacking anything, or nobody knows what.
        if (isBlank && isLast) {
          _isBlank = true;
          _isOnWay = false;
        } else {
          _way++;
          _made = null;
        }
      });
    });
    SchedulerBinding.instance.ensureVisualUpdate();
  }

  void _fail() => _next(isBlank: false);

  @override
  Widget build(BuildContext context) {
    // What it has drawn is known when the frame is over.
    SchedulerBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _isGoing) return;
      final RenderObject? ro = _room.currentContext?.findRenderObject();
      final bool isSeen = _isLost || (ro is RenderBox && ro.hasSize && !ro.size.isEmpty);
      if (isSeen || _isBlank) {
        _isOnWay = false;
      } else {
        _next(isBlank: true);
      }
    });
    if (_isLost) return const SampleNote(Samples._lack);
    try {
      _made ??= _ways[_way](context);
    } catch (_) {
      // What it is told asks for something that is not here.
      _fail();
      return const SizedBox.shrink();
    }
    return _Room(key: _room, width: widget.all._width, height: MediaQuery.sizeOf(context).height, child: KeyedSubtree(key: ValueKey<int>(_way), child: _made!));
  }
}

/// Gives a component as much room as it takes. One that has to know how high it may be gets a part of the screen.
class _Room extends SingleChildRenderObjectWidget {
  const _Room({required this.width, required this.height, super.key, super.child});
  final double? width;
  final double height;

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderRoom(width, height);

  @override
  void updateRenderObject(BuildContext context, _RenderRoom ro) {
    if (ro.width == width && ro.height == height) return;
    ro
      ..width = width
      ..height = height
      ..markNeedsLayout();
  }
}

class _RenderRoom extends RenderProxyBox {
  _RenderRoom(this.width, this.height);
  double? width;
  double height;

  /// Flutter reports what it cannot lay out and goes on. While this is being found out, nobody has to hear of it.
  static bool isTrying = false;
  static bool hasFailed = false;

  /// One that is as wide as its place is no wider than where it stands in the app, and on a wide screen it gets no more than this.
  static const double _wide = 480;
  static const double _usual = 400;
  static const double _share = 0.6;

  bool _tries(BoxConstraints room) {
    isTrying = true;
    hasFailed = false;
    try {
      child!.layout(room, parentUsesSize: true);
    } finally {
      isTrying = false;
    }
    return !hasFailed && child!.hasSize;
  }

  void _lay(double width) {
    if (_tries(BoxConstraints(maxWidth: width)) && child!.size.isFinite) return;
    child!.layout(BoxConstraints(maxWidth: width, maxHeight: height * _share), parentUsesSize: true);
  }

  @override
  void performLayout() {
    if (child == null) {
      size = constraints.smallest;
      return;
    }
    final double most = constraints.maxWidth;
    _lay(most);
    final double wide = width ?? (most > _wide ? _usual : most);
    if (wide < most && child!.hasSize && child!.size.width > most * 0.9) _lay(wide);
    size = constraints.constrain(child!.hasSize ? child!.size : Size.zero);
  }
}
