<?php

namespace Tests;

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use LogicException;

abstract class TestCase extends BaseTestCase
{
    public function createApplication(): Application
    {
        $app = parent::createApplication();
        $config = $app['config'];
        $connection = $config->get('database.default');
        $database = $config->get("database.connections.{$connection}");

        $inMemorySqlite = $connection === 'sqlite' && $database['database'] === ':memory:';
        $isolatedMysql = getenv('MYFCAM_TEST_MYSQL') === '1'
            && $connection === 'mysql'
            && $database['database'] === 'myfcam_test'
            && in_array($database['host'], ['127.0.0.1', 'localhost', '::1'], true)
            && empty($database['unix_socket']);

        if (! $app->environment('testing') || ! empty($database['url']) || ! ($inMemorySqlite || $isolatedMysql)) {
            throw new LogicException('Use in-memory SQLite or opt in to the local myfcam_test MySQL database.');
        }

        return $app;
    }
}
