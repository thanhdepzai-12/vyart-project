<?php

namespace App\Policies;

use App\Models\PhotoBoothPhoto;
use App\Models\User;

/**
 * Strict ownership policy for customer private Photo Booth results.
 * Admin statistics access MUST NOT grant access to another user's private photos.
 */
class PhotoBoothPhotoPolicy
{
    public function view(User $user, PhotoBoothPhoto $photo): bool
    {
        return (int) $photo->user_id === (int) $user->id;
    }

    public function download(User $user, PhotoBoothPhoto $photo): bool
    {
        return (int) $photo->user_id === (int) $user->id;
    }

    public function delete(User $user, PhotoBoothPhoto $photo): bool
    {
        return (int) $photo->user_id === (int) $user->id;
    }
}
