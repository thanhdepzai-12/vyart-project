<!doctype html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex, nofollow">
    <title>Ảnh của bạn · VYART Photo Booth</title>
    <link rel="stylesheet" href="/photobooth-share.css?v=2">
    <script src="/photobooth-share.js" defer></script>
</head>
<body>
    <main data-photo-share data-image-url="{{ $imageUrl }}" data-filename="{{ $filename }}">
        <header>
            <p>VYART Photo Booth</p>
            <h1>Ảnh của bạn</h1>
        </header>
        <figure>
            <img id="guest-photo" alt="Ảnh bạn vừa chụp tại VYART Photo Booth" hidden>
            <noscript><img src="{{ $imageUrl }}" alt="Ảnh bạn vừa chụp tại VYART Photo Booth"></noscript>
        </figure>
        <div class="photo-actions">
            <a id="save-photo" href="{{ $downloadUrl }}" download="{{ $filename }}">Lưu ảnh</a>
            <p id="photo-status" role="status"></p>
        </div>
    </main>
</body>
</html>
