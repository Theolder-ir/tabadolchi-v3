<?php
// POST /admin/ads/{id}/pin → ad_manage.php (op=pin)
$_GET['op'] = 'pin';
require __DIR__ . '/ad_manage.php';
