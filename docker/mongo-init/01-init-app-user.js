/**
 * MongoDB Container Initialization Script: Least-Privilege Application User
 *
 * Executed automatically by the official MongoDB image on initial container boot
 * when mounted into /docker-entrypoint-initdb.d/
 */

(function () {
  const appDbName = process.env.MONGO_APP_DB || 'inbox_health_hms';
  const appUser = process.env.MONGO_APP_USER || 'hms_app';
  const appPassword = process.env.MONGO_APP_PASSWORD;

  if (!appPassword) {
    print('[HMS Mongo Init] No MONGO_APP_PASSWORD specified; skipping dedicated application user creation.');
    return;
  }

  print(`[HMS Mongo Init] Initializing least-privilege user for database '${appDbName}'...`);

  const appDb = db.getSiblingDB(appDbName);

  // Check if the application user already exists using getUser()
  const existingUser = appDb.getUser(appUser);

  if (existingUser) {
    print(`[HMS Mongo Init] User '${appUser}' already exists on '${appDbName}'. Skipping creation.`);
    return;
  }

  // Create application user restricted strictly to appDbName with least privilege (readWrite)
  appDb.createUser({
    user: appUser,
    pwd: appPassword,
    roles: [
      { role: 'readWrite', db: appDbName },
    ],
  });

  print(`[HMS Mongo Init] Successfully created least-privilege application user '${appUser}' on '${appDbName}'.`);
})();
