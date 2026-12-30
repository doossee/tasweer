import 'package:flutter/material.dart';

import '../theme/colors.dart';
import '../widgets/app_button.dart';
import '../widgets/product_card.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  int _count = 0;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Лавка'),
        backgroundColor: AppColors.sand,
      ),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          // The first thing that people see.
          Text(
            'Свежий хлеб каждый день',
            style: theme.textTheme.headlineSmall,
          ),
          const SizedBox(height: 8),
          Text(
            'В корзине: $_count',
            style: TextStyle(color: theme.colorScheme.outline),
          ),
          const Row(
            spacing: 16,
            children: [
              Expanded(
                child: ProductCard(title: 'Ржаной', price: '120', isNew: true),
              ),
              Expanded(
                child: ProductCard(title: 'Багет', price: '90'),
              ),
            ],
          ),
          Row(
            spacing: 12,
            children: [
              AppButton(
                label: 'В корзину',
                onPressed: () => setState(() => _count++),
              ),
              AppButton(
                label: 'Открыть корзину',
                tone: ButtonTone.quiet,
                onPressed: () {},
              ),
            ],
          ),
        ],
      ),
    );
  }
}
