export const demoTables = [
  ['8f4f74dbbcdb4f41bb2510a692432007', '07'],
  ['11f156ea111b4e70a8cf9b281b125001', '01'],
  ['40f3005af4ca42b7a412829c685cd002', '02'],
  ['26ebbb032a8a4316b93692d8641cb003', '03'],
  ['21ff44a5889b49f2ad1bdc5acd67e004', '04'],
  ['0da780a033714bc2ab07ce3d480c9005', '05'],
  ['142ee04958b84a9f8e2a3f4fb1dc0006', '06'],
  ['6df5e6b4190a445c8cd546039d258008', '08']
];

const dishes = [
  ['paneer', 'Charred Paneer Tikka', 'Small Plates', 'Flame-grilled paneer, pickled onions and house mint chutney.', 34500, 'paneer', 1, 1],
  ['pizza', 'Wild Mushroom Pizza', 'Mains', 'Wood-fired sourdough, wild mushrooms, mozzarella and basil.', 49500, 'pizza', 1, 0],
  ['latte', 'Iced Spanish Latte', 'Coffee & Drinks', 'Double-shot espresso, condensed milk and plenty of ice.', 24500, 'latte', 1, 0],
  ['brownie', 'Dark Chocolate Brownie', 'Desserts', 'Warm skillet brownie, vanilla ice cream and dark chocolate sauce.', 28500, 'brownie', 1, 0]
];

export function venueSeed(db, demo) {
  const venue = db.prepare('INSERT OR IGNORE INTO venue (id,name,location,hero_title,intro,accepting) VALUES (1,?,?,?,?,?)');
  if (!demo) return [venue.bind('Your Restaurant', '', 'Welcome to our table.', 'Browse our menu and order from your table.', 0)];
  return [
    venue.bind('Saffron & Ember', 'Mumbai, India', 'Good food.\nGreat company.', 'Small plates, wood-fired favourites and coffee worth making time for.', 1),
    ...dishes.map(dish => db.prepare('INSERT OR IGNORE INTO menu (id,name,category,description,price,image,vegetarian,popular) VALUES (?,?,?,?,?,?,?,?)').bind(...dish)),
    ...demoTables.map(table => db.prepare('INSERT OR IGNORE INTO dining_tables (id,label) VALUES (?,?)').bind(...table)),
  ];
}
