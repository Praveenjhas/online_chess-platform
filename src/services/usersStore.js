class UsersStore {
  constructor() {
    this.usersById = new Map();
    this.usersByUsername = new Map();
  }

  create(user) {
    this.usersById.set(user.id, user);
    this.usersByUsername.set(user.username, user);
    return user;
  }

  getByUsername(username) {
    return this.usersByUsername.get(username) || null;
  }

  getById(id) {
    return this.usersById.get(id) || null;
  }
}

const usersStore = new UsersStore();

module.exports = { usersStore };
