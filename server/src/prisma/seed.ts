import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const SALT_ROUNDS = 12;

async function main() {
  console.log('Seeding...');

  // ── SUPER_ADMIN ───────────────────────────────────────────────────────────────
  const superHash = await bcrypt.hash('super123', SALT_ROUNDS);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'super@constru.dev' },
    update: {},
    create: { email: 'super@constru.dev', passwordHash: superHash, role: 'SUPER_ADMIN', isActive: true },
  });

  // ── Organização Demo ──────────────────────────────────────────────────────────
  const org = await prisma.organization.upsert({
    where: { id: 'cldefaultorg0000000000000' },
    update: {},
    create: {
      id: 'cldefaultorg0000000000000',
      name: 'Primeway Construção Civil',
      isActive: true,
      address: 'Rua Maria Osório Nogueira, nº 640, Cidade Salvador - Jacareí',
      email: 'contato@primeway.com.br',
      phone: '(11) 99482-9662',
      nextQuoteNumber: 400,
    },
  });

  // ── Usuários ──────────────────────────────────────────────────────────────────
  const adminHash   = await bcrypt.hash('admin123',   SALT_ROUNDS);
  const salesHash   = await bcrypt.hash('sales123',   SALT_ROUNDS);
  const financeHash = await bcrypt.hash('finance123', SALT_ROUNDS);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@constru.dev' },
    update: {},
    create: { email: 'admin@constru.dev', passwordHash: adminHash, role: 'ADMIN', isActive: true, organizationId: org.id },
  });
  await prisma.user.upsert({
    where: { email: 'vendas@constru.dev' },
    update: {},
    create: { email: 'vendas@constru.dev', passwordHash: salesHash, role: 'SALES', isActive: true, organizationId: org.id },
  });
  await prisma.user.upsert({
    where: { email: 'financeiro@constru.dev' },
    update: {},
    create: { email: 'financeiro@constru.dev', passwordHash: financeHash, role: 'FINANCE', isActive: true, organizationId: org.id },
  });

  // ── Clientes ──────────────────────────────────────────────────────────────────
  const clientsData = [
    { name: 'Juninho',         taxId: '111.111.111-11', address: 'Caçapava - SP',               phone: '(12) 99111-1111', email: 'juninho@email.com' },
    { name: 'Maria Silva',     taxId: '222.222.222-22', address: 'Jacareí - SP',                 phone: '(12) 99222-2222', email: 'maria@email.com' },
    { name: 'Carlos Ferreira', taxId: '333.333.333-33', address: 'São José dos Campos - SP',    phone: '(12) 99333-3333', email: 'carlos@email.com' },
    { name: 'Construtora ABC', taxId: '12.345.678/0001-90', address: 'Taubaté - SP',            phone: '(12) 99444-4444', email: 'contato@abc.com.br' },
    { name: 'Roberto Almeida', taxId: '444.444.444-44', address: 'Guaratinguetá - SP',          phone: '(12) 99555-5555', email: 'roberto@email.com' },
  ];

  const clients = [];
  for (const c of clientsData) {
    const client = await prisma.client.upsert({
      where: { taxId_organizationId: { taxId: c.taxId, organizationId: org.id } },
      update: {},
      create: { ...c, isActive: true, organizationId: org.id },
    });
    clients.push(client);
  }

  // ── Produtos ──────────────────────────────────────────────────────────────────
  // basePrice e finalPrice em centavos
  const productsData = [
    { name: 'Motobomba Pressurizadora Texius 1CV', basePrice: 199992, markupPercent: 25.0, finalPrice: 249990, unit: 'un', stockQty: 8,  minStock: 2 },
    { name: 'Válvula Transferidora de Pressão Caixa D\'Água', basePrice: 21760, markupPercent: 25.0, finalPrice: 27200, unit: 'un', stockQty: 15, minStock: 3 },
    { name: 'Boia Elétrica',                       basePrice: 6400,  markupPercent: 25.0, finalPrice: 8000,  unit: 'un', stockQty: 20, minStock: 5 },
    { name: 'Kit Hidráulico para Instalação',       basePrice: 32000, markupPercent: 25.0, finalPrice: 40000, unit: 'un', stockQty: 10, minStock: 2 },
    { name: 'Aquecedor Solar 200L',                 basePrice: 180000, markupPercent: 30.0, finalPrice: 234000, unit: 'un', stockQty: 4, minStock: 1 },
    { name: 'Coletor Solar Plano',                  basePrice: 60000, markupPercent: 30.0, finalPrice: 78000,  unit: 'un', stockQty: 6, minStock: 2 },
    { name: 'Registro de Gaveta 3/4"',              basePrice: 1800,  markupPercent: 40.0, finalPrice: 2520,  unit: 'un', stockQty: 50, minStock: 10 },
    { name: 'Tubo PVC Soldável 25mm (6m)',          basePrice: 1200,  markupPercent: 40.0, finalPrice: 1680,  unit: 'barra', stockQty: 30, minStock: 5 },
    { name: 'Joelho 90° PVC 25mm',                 basePrice: 120,   markupPercent: 50.0, finalPrice: 180,   unit: 'un', stockQty: 100, minStock: 20 },
    { name: 'Mão de Obra de Instalação',            basePrice: 68000, markupPercent: 25.0, finalPrice: 85000, unit: 'serv', stockQty: 0, minStock: null },
  ];

  const products = [];
  for (const p of productsData) {
    const existing = await prisma.product.findFirst({ where: { name: p.name, organizationId: org.id } });
    if (!existing) {
      const product = await prisma.product.create({
        data: { ...p, markupPercent: p.markupPercent, isActive: true, organizationId: org.id },
      });
      products.push(product);
    } else {
      products.push(existing);
    }
  }

  // Índice por nome para facilitar montagem dos kits
  const productByName = new Map(products.map((p) => [p.name, p]));

  // ── Kits ──────────────────────────────────────────────────────────────────────
  const kitsData = [
    {
      name: 'Kit Instalação de Pressurizador',
      items: [
        { productName: 'Motobomba Pressurizadora Texius 1CV',          quantity: 1 },
        { productName: 'Válvula Transferidora de Pressão Caixa D\'Água', quantity: 1 },
        { productName: 'Boia Elétrica',                                 quantity: 1 },
        { productName: 'Kit Hidráulico para Instalação',                quantity: 1 },
      ],
    },
    {
      name: 'Kit Aquecimento Solar Básico',
      items: [
        { productName: 'Aquecedor Solar 200L', quantity: 1 },
        { productName: 'Coletor Solar Plano',  quantity: 2 },
        { productName: 'Registro de Gaveta 3/4"', quantity: 2 },
        { productName: 'Tubo PVC Soldável 25mm (6m)', quantity: 3 },
      ],
    },
  ];

  for (const k of kitsData) {
    const existing = await prisma.kit.findFirst({ where: { name: k.name, organizationId: org.id } });
    if (!existing) {
      const totalPrice = k.items.reduce((sum, i) => {
        const p = productByName.get(i.productName);
        return sum + (p ? p.finalPrice * i.quantity : 0);
      }, 0);

      await prisma.kit.create({
        data: {
          name: k.name,
          totalPrice,
          isActive: true,
          organizationId: org.id,
          items: {
            create: k.items.map((i) => ({
              productId: productByName.get(i.productName)!.id,
              quantity: i.quantity,
            })),
          },
        },
      });
    }
  }

  console.log(`✓ SUPER_ADMIN  → ${superAdmin.email} (senha: super123)`);
  console.log(`✓ Org          → ${org.name}`);
  console.log(`✓ ADMIN        → ${admin.email} (senha: admin123)`);
  console.log(`✓ Clientes     → ${clients.length}`);
  console.log(`✓ Produtos     → ${products.length}`);
  console.log(`✓ Kits         → ${kitsData.length}`);
  console.log('Done.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
