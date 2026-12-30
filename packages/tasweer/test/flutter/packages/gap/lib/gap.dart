// A made-up package for tests: room between the parts of a row.
import 'package:flutter/widgets.dart';

class Gap extends StatelessWidget {
  const Gap(this.mainAxisExtent, {super.key, this.color});
  final double mainAxisExtent;
  final Color? color;
}
