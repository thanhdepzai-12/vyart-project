<?php

namespace App\Services\Catalog;

use App\Repositories\Catalog\TaxonomyRepository;
use Illuminate\Database\Eloquent\Collection;

class TaxonomyService
{
    public function __construct(private readonly TaxonomyRepository $taxonomies) {}

    public function brands(): Collection
    {
        return $this->taxonomies->activeBrands();
    }
}
