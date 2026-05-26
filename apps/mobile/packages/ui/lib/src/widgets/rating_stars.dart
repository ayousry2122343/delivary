import 'package:flutter/material.dart';
import '../theme/colors.dart';

class RatingStars extends StatelessWidget {
  const RatingStars({super.key, required this.rating, this.size = 16, this.onRatingChanged});

  final double rating;
  final double size;
  final ValueChanged<int>? onRatingChanged;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: List.generate(5, (index) {
        final starValue = index + 1;
        final icon = rating >= starValue
            ? Icons.star_rounded
            : rating >= starValue - 0.5
                ? Icons.star_half_rounded
                : Icons.star_border_rounded;

        return GestureDetector(
          onTap: onRatingChanged != null ? () => onRatingChanged!(starValue) : null,
          child: Icon(icon, size: size, color: DelivaryColors.warning),
        );
      }),
    );
  }
}
