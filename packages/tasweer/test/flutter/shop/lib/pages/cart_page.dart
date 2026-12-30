import 'package:flutter/material.dart';

import '../widgets/app_button.dart';

const _items = [('Ржаной', 120), ('Багет', 90)];

class CartPage extends StatelessWidget {
  const CartPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Корзина')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final (name, price) in _items)
              ListTile(title: Text(name), trailing: Text('$price ₽')),
            const Divider(),
            const Text('Итого 210 ₽', textAlign: TextAlign.end),
            AppButton(label: 'Оформить', onPressed: () {}),
          ],
        ),
      ),
    );
  }
}
