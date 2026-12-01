const mineiroCatalogRevision = "cardapio-2026-12-01";
const mineiroCatalog = {
  "Hambúrgueres artesanais": [
    ["Smash Salada",22,"Pão, maionese especial, queijo, alface, tomate, pickles e cebola roxa."],
    ["Smash Cheddar",25,"Pão, maionese especial, smash, bacon e cheddar."],
    ["Smash Queijo Duplo",27,"Pão, maionese especial, smash, bacon, mussarela e catupiry.","smash qqueijo duplo"],
    ["Smash Especial",29,"Pão, maionese especial, mussarela, bacon, cebola caramelizada e molho barbecue."],
    ["Smash Duplo",39,"Pão, maionese especial, dois smash burgers, cheddar e bacon em dobro."],
    ["Mineiro Supremo",35,"Carne bovina desfiada, mussarela, catupiry, cebola caramelizada e molho especial.","artesanal mineiro supremo"],
    ["Smash Abacaxi",32,"Pão artesanal, smash artesanal, mussarela, bacon, abacaxi grelhado, maionese especial e mel."]
  ],
  "Hambúrgueres tradicionais": [
    ["Misto Americano",14,"Bife, presunto, mussarela e ovo."],
    ["Hambúrguer",17,"Bife, presunto, mussarela, alface, tomate e batata palha."],
    ["X-Egg",19,"Bife, presunto, mussarela, ovo, alface, tomate e batata palha."],
    ["X-Bacon",22,"Bife, presunto, mussarela, alface, tomate, bacon e batata palha."],
    ["X-Egg-Bacon",25,"Bife, presunto, mussarela, alface, tomate, ovo, bacon, milho e batata palha."],
    ["X-Mineiro",30,"Dois bifes, presunto, mussarela, dois ovos, bacon, alface, tomate, milho e batata palha."]
  ],
  "Porções": [
    ["Fritas",18],["Fritas com Bacon",25,"","fritas c bacon"],
    ["Fritas com Carne Suína",35,"","fritas c carne suina"],
    ["Fritas com Carne Bovina",45,"","fritas c carne bovina"]
  ],
  "Diversos": [
    ["Macarrão na Chapa",20,"Cubos de frango, calabresa, cebola, tomate e milho.","macarrao"],
    ["Pão com Pernil",15,"Pão de sal, cebola, tomate, milho e alface."],
    ["Omelete Recheado",20,"Três ovos, presunto, mussarela, bacon e cebola."],
    ["Macarrão à Bolonhesa",25,"Molho de carne moída, mussarela, milho e azeitonas.","bolonhesa"]
  ],
  "Bebidas": [
    ["Refri 200 ml",3,"Coca, Fanta e Guaraná."],["Refri lata",6,"Coca, Fanta e Guaraná."],
    ["Refri 600 ml",7,"Coca, Fanta e Guaraná."],["Refri 1 litro",9,"Coca, Fanta e Guaraná.","refri 1L"],
    ["Refri Guaraná 2 litros",12,"Guaraná.","refri guarana 2L"],["Refri Coca ou Fanta 2 litros",14,"Coca ou Fanta.","refri 2 L"],
    ["Suco lata",7,"Del Valle."],["Suco 1 litro",8,"Del Valle.","suco 1L"],
    ["Água sem gás",2.5],["Água com gás",3]
  ],
  "Adicionais": [
    ["Cebola roxa",2],["Ovo",2],["Presunto",2.5],["Mussarela",2.5],["Smash",6.5],["Calabresa",3],
    ["Bacon",4],["Pickles",4],["Bife de hambúrguer",2.5],["Cheddar",5],["Molho especial",3],
    ["Catupiry",5],["Cebola caramelizada",4],
    ["Batata + refri com hambúrguer",12,"Adicional por hambúrguer comprado."]
  ]
};

function applyMineiroCatalog(state) {
  if (state.mineiroCatalogRevision === mineiroCatalogRevision) return state;
  const normalize = name => String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  for (const [category, entries] of Object.entries(mineiroCatalog)) {
    for (const [name, price, description = "", alias] of entries) {
      const key = normalize(name);
      const values = {name, category, price, description, active:true};
      const existing = state.products.find(p=>normalize(p.name)===key || (alias && normalize(p.name)===normalize(alias)));
      if (existing) Object.assign(existing,values);
      else state.products.push({id:"mineiro-"+key,stock:null,...values});
    }
  }
  state.mineiroCatalogRevision = mineiroCatalogRevision;
  return state;
}
