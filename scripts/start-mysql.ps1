$ini = "C:\Users\91984\AppData\Local\lappify-mysql\my.ini"
$mysqld = "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe"
$listening = Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue
if ($listening) {
    Write-Host "MySQL is already listening on port 3306."
    exit 0
}
if (-not (Test-Path $mysqld)) {
    Write-Error "mysqld.exe was not found. Start your own MySQL server, then create database lappify_admin_db."
    exit 1
}
if (-not (Test-Path $ini)) {
    Write-Error "Missing $ini. Initialize a MySQL data directory or start an existing server."
    exit 1
}
Start-Process -FilePath $mysqld -ArgumentList "--defaults-file=$ini" -WindowStyle Hidden
Write-Host "Started MySQL with $ini"
