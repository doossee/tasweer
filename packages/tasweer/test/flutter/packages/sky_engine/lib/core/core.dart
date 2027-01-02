// As much of what the language has by itself as the tests name.
library dart.core;

class Object {
  const Object();
}

abstract final class bool {}

abstract class num {}

abstract final class int extends num {}

abstract final class double extends num {}

abstract final class String {}

abstract class Iterable<E> {}

abstract interface class List<E> implements Iterable<E> {}

abstract interface class Set<E> implements Iterable<E> {}

abstract interface class Map<K, V> {}

class Duration {
  const Duration({int days = 0, int hours = 0, int minutes = 0, int seconds = 0, int milliseconds = 0, int microseconds = 0});
}

class DateTime {
  DateTime(int year, [int month = 1, int day = 1, int hour = 0, int minute = 0, int second = 0, int millisecond = 0, int microsecond = 0]);
  DateTime.utc(int year, [int month = 1, int day = 1, int hour = 0, int minute = 0, int second = 0, int millisecond = 0, int microsecond = 0]);
  DateTime.now();
}

abstract interface class Uri {
  static Uri parse(String uri) => throw '';
}

void print(Object? object) {}
