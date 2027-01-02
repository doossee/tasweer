// A made-up package for tests: boxes that hold what is in them at a place that goes by their name.
import 'package:flutter/widgets.dart';

class BottomBox extends Align {
  const BottomBox({super.key, super.widthFactor, super.heightFactor, super.child}) : super(alignment: Alignment.bottomCenter);
}

class TopBox extends Align {
  const TopBox({super.key, super.alignment = Alignment.topCenter, super.child});
}
