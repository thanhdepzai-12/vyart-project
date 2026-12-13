<?php

namespace App\Http\Controllers\PhotoBooth;

use App\Http\Requests\PhotoBooth\DesktopPhotoRequest;
use App\Services\PhotoBooth\DesktopPhotoService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DesktopPhotoShareController
{
    public function __construct(private readonly DesktopPhotoService $photos) {}

    public function show(Request $request, int $id): Response
    {
        $photo = $this->photos->shared($id, DesktopPhotoRequest::allowsLocalGallery($request));
        $filename = pathinfo($photo->object_key, PATHINFO_FILENAME).'.png';
        $expires = Carbon::createFromTimestamp((int) $request->query('expires'));
        $parameters = ['id' => $id];

        return response()->view('photobooth.desktop-share', [
            'filename' => $filename,
            'imageUrl' => URL::temporarySignedRoute('desktop.photos.share.image', $expires, $parameters + ['format' => 'png'], absolute: false),
            'downloadUrl' => URL::temporarySignedRoute('desktop.photos.share.image', $expires, $parameters + ['download' => 1, 'format' => 'png'], absolute: false),
        ], headers: [
            'Cache-Control' => 'private, no-store',
            'Referrer-Policy' => 'no-referrer',
            'X-Robots-Tag' => 'noindex, nofollow',
            'Content-Security-Policy' => "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
        ]);
    }

    public function image(Request $request, int $id): StreamedResponse|Response
    {
        $photo = $this->photos->shared($id, DesktopPhotoRequest::allowsLocalGallery($request));
        $filename = basename($photo->object_key);
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';
        $format = $request->query('format');
        if (is_string($format) || str_ends_with($filename, '.webp')) {
            $format ??= 'png';
            $bytes = $this->photos->exportShared($photo, $format);
            $filename = pathinfo($filename, PATHINFO_FILENAME).'.'.($format === 'jpeg' ? 'jpg' : 'png');

            return response($bytes, headers: [
                'Content-Type' => 'image/'.$format,
                'Content-Disposition' => $disposition.'; filename="'.$filename.'"',
                'Cache-Control' => 'private, no-store',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }
        $stream = $this->photos->openShared($photo);

        return response()->stream(function () use ($stream): void {
            try {
                fpassthru($stream);
            } finally {
                fclose($stream);
            }
        }, headers: [
            'Content-Type' => str_ends_with($filename, '.png') ? 'image/png' : 'image/jpeg',
            'Content-Length' => (string) $photo->file_size,
            'Content-Disposition' => $disposition.'; filename="'.$filename.'"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
