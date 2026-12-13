<?php

namespace App\Repositories\Catalog;

use App\Models\Brand;
use Illuminate\Database\Eloquent\Collection;

class TaxonomyRepository
{
    public function activeBrands(): Collection
    {
        return Brand::query()->where('is_active', true)->orderBy('name')->orderBy('id')->get();
    }
}
