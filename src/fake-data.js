// dev only: values for the "Điền dữ liệu mẫu" buttons
const random = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const image = (path) => `https://cdn.dummyjson.com/product-images/${path}/thumbnail.webp`;

// type, name, description, lowest price (nghìn đồng), image, attributes
const PRODUCTS = [
    ['Clothing', 'Áo sơ mi caro nam', 'Vải mềm, thoáng, dễ phối với quần jean.', 250, 'mens-shirts/man-plaid-shirt', { brand: 'Classic Wear', size: 'L', material: 'Cotton' }],
    ['Electronics', 'iPhone 13 Pro 128GB', 'Màn hình 120Hz, ba camera sau.', 13500, 'smartphones/iphone-13-pro', { brand: 'Apple', model: 'iPhone 13 Pro', color: 'Xanh' }],
    ['Furniture', 'Ghế xoay Saarinen', 'Lưng ghế ôm, hợp phòng làm việc và phòng họp.', 4200, 'furniture/knoll-saarinen-executive-conference-chair', { brand: 'Knoll', size: '66 x 61 x 80 cm', material: 'Vải, thép' }],
    ['Clothing', 'Đầm xám dáng dài', 'Dáng suông, mặc đi làm hay đi chơi đều hợp.', 420, 'tops/gray-dress', { brand: 'Mây', size: 'M', material: 'Linen' }],
    ['Electronics', 'Tai nghe AirPods Max bạc', 'Chống ồn chủ động, đệm tai êm.', 9900, 'mobile-accessories/apple-airpods-max-silver', { brand: 'Apple', model: 'AirPods Max', color: 'Bạc' }],
    ['Furniture', 'Tủ đầu giường gỗ anh đào', 'Có ngăn kéo, mặt gỗ phủ mờ.', 1800, 'furniture/bedside-table-african-cherry', { brand: 'Furniture Co.', size: '45 x 40 x 55 cm', material: 'Gỗ anh đào' }],
    ['Clothing', 'Áo sơ mi nam tay ngắn', 'Form rộng vừa, vải nhẹ cho mùa hè.', 220, 'mens-shirts/man-short-sleeve-shirt', { brand: 'Casual Comfort', size: 'XL', material: 'Cotton pha' }],
    ['Electronics', 'Laptop Lenovo Yoga 920', 'Màn hình cảm ứng xoay gập 360 độ.', 16500, 'laptops/lenovo-yoga-920', { brand: 'Lenovo', model: 'Yoga 920', color: 'Đồng' }],
    ['Furniture', 'Sofa Annibale Colombo', 'Khung gỗ chắc, nệm bọc da.', 28000, 'furniture/annibale-colombo-sofa', { brand: 'Annibale Colombo', size: '220 x 95 x 85 cm', material: 'Da, gỗ' }],
];

let next = random(0, PRODUCTS.length - 1);

// walks the list, so clicking again always gives another product
export const fakeProduct = () => {
    const [product_type, name, product_description, basePrice, path, attributes] =
        PRODUCTS[next++ % PRODUCTS.length];
    return {
        product_type,
        product_name: name,
        product_description,
        product_price: (basePrice + random(0, 20) * 10) * 1000,
        product_quantity: random(1, 100),
        product_thumb: image(path),
        ...attributes,
    };
};

export const fakeShop = () => {
    const id = Date.now().toString(36);
    return { name: `Shop thử ${id}`, email: `shop-${id}@example.com`, password: '123456' };
};
