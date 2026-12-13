<?php

namespace Tests\Unit;

use App\Repositories\Catalog\CategoryRepository;
use App\Services\Catalog\CategoryService;
use Illuminate\Pagination\LengthAwarePaginator;
use PHPUnit\Framework\TestCase;

class CategoryServiceTest extends TestCase
{
    public function test_it_preserves_the_repository_paginator_for_the_api_resource(): void
    {
        $paginator = new LengthAwarePaginator([], 0, 10, 2);
        $repository = $this->createMock(CategoryRepository::class);
        $repository->expects($this->once())
            ->method('paginateActive')
            ->with(2, 10)
            ->willReturn($paginator);

        $this->assertSame($paginator, new CategoryService($repository)->listActive(2, 10));
    }
}
