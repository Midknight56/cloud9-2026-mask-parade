import sys

try:
    import cv2
    import numpy as np
except ImportError:
    print('SKIP no cv2')
    raise SystemExit(0)


def main() -> int:
    if len(sys.argv) != 3:
        print('usage: qr_decode_check.py MATRIX_FILE EXPECTED_TEXT', file=sys.stderr)
        return 2

    with open(sys.argv[1], encoding='ascii') as matrix_file:
        rows = [line.strip() for line in matrix_file if line.strip()]
    if not rows or any(len(row) != len(rows) or set(row) - {'0', '1'} for row in rows):
        print('invalid QR matrix', file=sys.stderr)
        return 2

    modules = np.array([[pixel == '1' for pixel in row] for row in rows], dtype=np.uint8)
    image = np.full(((len(rows) + 8) * 10, (len(rows) + 8) * 10), 255, dtype=np.uint8)
    for y, row in enumerate(modules):
        for x, dark in enumerate(row):
            if dark:
                image[(y + 4) * 10:(y + 5) * 10, (x + 4) * 10:(x + 5) * 10] = 0

    detector = cv2.QRCodeDetector()
    decoded, corners, _ = detector.detectAndDecode(image)
    if corners is None:
        # A missed locator at 10 px per module can be visible at 2 px.
        # Keep the full matrix and quiet zone. Never retry a wrong payload.
        decoded, _, _ = detector.detectAndDecode(image[::5, ::5].copy())
    if decoded != sys.argv[2]:
        print(f'QR decode mismatch: {decoded!r}', file=sys.stderr)
        return 1
    print('OK')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())