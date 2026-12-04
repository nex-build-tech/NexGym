import 'package:flutter_test/flutter_test.dart';
import 'package:nexgym_mobile/main.dart';

void main() {
  testWidgets('NexGym app renders login screen', (WidgetTester tester) async {
    await tester.pumpWidget(const NexGymApp());
    expect(find.text('NexGym Mobile'), findsOneWidget);
  });
}
