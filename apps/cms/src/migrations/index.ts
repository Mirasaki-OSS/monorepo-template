import * as migration_20261213_143512_initial from './20261213_143512_initial';
import * as migration_20261213_154516_blog_upgrade from './20261213_154516_blog_upgrade';

export const migrations = [
	{
		up: migration_20261213_143512_initial.up,
		down: migration_20261213_143512_initial.down,
		name: '20261213_143512_initial',
	},
	{
		up: migration_20261213_154516_blog_upgrade.up,
		down: migration_20261213_154516_blog_upgrade.down,
		name: '20261213_154516_blog_upgrade',
	},
];
