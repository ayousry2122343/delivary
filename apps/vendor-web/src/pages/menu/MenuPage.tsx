import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/auth-context';
import { menuApi, type Category, type Product } from '../../api/menu.api';
import { PlusIcon, PencilIcon, TrashIcon, EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';

export default function MenuPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const vendorId = user?.vendorId ?? '';
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [newProduct, setNewProduct] = useState({ name: '', price: '' });

  useEffect(() => {
    if (!vendorId) {
      setLoading(false);
      return;
    }
    menuApi
      .getCategories(vendorId)
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) setSelectedCategory(cats[0].id);
      })
      .finally(() => setLoading(false));
  }, [vendorId]);

  useEffect(() => {
    if (vendorId && selectedCategory) {
      menuApi.getProducts(vendorId, { categoryId: selectedCategory }).then(setProducts);
    }
  }, [vendorId, selectedCategory]);

  const handleToggleAvailability = async (product: Product) => {
    const updated = await menuApi.toggleAvailability(product.id, !product.isAvailable);
    setProducts((prev) => prev.map((p) => (p.id === product.id ? updated : p)));
  };

  const handleDeleteProduct = async (id: string) => {
    if (confirm(t('menu.confirmDelete'))) {
      await menuApi.deleteProduct(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory || !vendorId) return;
    const product = await menuApi.createProduct(vendorId, {
      name: newProduct.name,
      price: parseFloat(newProduct.price),
      categoryId: selectedCategory,
    });
    setProducts((prev) => [...prev, product]);
    setNewProduct({ name: '', price: '' });
    setShowAddProduct(false);
  };

  const handleAddCategory = async () => {
    if (!vendorId) return;
    const name = prompt(t('menu.categoryName'));
    if (name) {
      const category = await menuApi.createCategory(vendorId, { name });
      setCategories((prev) => [...prev, category]);
    }
  };

  if (loading)
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-8 bg-surface-sunken rounded w-48" />
        <div className="h-64 bg-surface-sunken rounded-2xl" />
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-display font-bold text-ink">{t('menu.title')}</h1>
        <button onClick={handleAddCategory} className="flex items-center gap-1 px-3 py-2 bg-brand-500 text-white text-sm rounded-lg hover:bg-brand-600 transition-colors">
          <PlusIcon className="w-4 h-4" /> {t('menu.addCategory')}
        </button>
      </div>

      {/* Category tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              selectedCategory === cat.id ? 'bg-brand-500 text-white' : 'bg-surface-sunken text-ink-soft hover:text-ink'
            }`}
          >
            {cat.name} <span className="tabular-nums">({cat.productCount})</span>
          </button>
        ))}
      </div>

      {/* Add product button */}
      <button
        onClick={() => setShowAddProduct(!showAddProduct)}
        className="flex items-center gap-1 text-sm text-brand-600 hover:text-brand-700"
      >
        <PlusIcon className="w-4 h-4" /> {t('menu.addProduct')}
      </button>

      {/* Add product form */}
      {showAddProduct && (
        <form onSubmit={handleAddProduct} className="bg-surface border border-line rounded-2xl p-4 flex gap-3 items-end">
          <div className="flex-1">
            <label className="block text-xs text-ink-soft mb-1">{t('menu.productName')}</label>
            <input
              value={newProduct.name}
              onChange={(e) => setNewProduct((p) => ({ ...p, name: e.target.value }))}
              className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm text-ink focus:ring-2 focus:ring-brand-400 outline-none"
              required
            />
          </div>
          <div className="w-28">
            <label className="block text-xs text-ink-soft mb-1">{t('menu.price')}</label>
            <input
              type="number"
              step="0.01"
              value={newProduct.price}
              onChange={(e) => setNewProduct((p) => ({ ...p, price: e.target.value }))}
              className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm text-ink tabular-nums focus:ring-2 focus:ring-brand-400 outline-none"
              required
            />
          </div>
          <button type="submit" className="px-4 py-2 bg-brand-500 text-white text-sm rounded-lg hover:bg-brand-600 transition-colors">
            {t('common.save')}
          </button>
        </form>
      )}

      {/* Products list */}
      <div className="space-y-2">
        {products.length === 0 ? (
          <div className="text-center py-12 text-ink-soft">{t('menu.noProducts')}</div>
        ) : (
          products.map((product) => (
            <div key={product.id} className={`bg-surface border border-line rounded-2xl p-4 flex items-center justify-between ${!product.isAvailable ? 'opacity-50' : ''}`}>
              <div>
                <p className="font-medium text-ink">{product.name}</p>
                {product.description && <p className="text-sm text-ink-soft">{product.description}</p>}
                <p className="text-sm font-semibold text-brand-600 mt-1 tabular-nums">{product.price.toFixed(2)} EGP</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => handleToggleAvailability(product)} className="p-2 rounded-lg hover:bg-surface-sunken transition-colors" title={product.isAvailable ? t('menu.markUnavailable') : t('menu.markAvailable')}>
                  {product.isAvailable ? <EyeIcon className="w-5 h-5 text-success" /> : <EyeSlashIcon className="w-5 h-5 text-ink-soft" />}
                </button>
                <button className="p-2 rounded-lg hover:bg-surface-sunken transition-colors">
                  <PencilIcon className="w-5 h-5 text-ink-soft" />
                </button>
                <button onClick={() => handleDeleteProduct(product.id)} className="p-2 rounded-lg hover:bg-danger/10 transition-colors">
                  <TrashIcon className="w-5 h-5 text-danger" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
