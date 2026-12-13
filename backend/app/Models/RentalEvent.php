<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['rental_order_id', 'actor_id', 'type', 'notes'])]
class RentalEvent extends Model {}
