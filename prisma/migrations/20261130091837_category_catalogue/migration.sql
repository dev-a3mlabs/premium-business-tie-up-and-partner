-- CreateTable
CREATE TABLE `categories` (
    `id` VARCHAR(48) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` VARCHAR(400) NOT NULL,
    `icon` VARCHAR(40) NOT NULL,
    `sort_order` INTEGER NOT NULL,
    `active` BOOLEAN NOT NULL,
    `seo_title` VARCHAR(200) NOT NULL,
    `seo_description` VARCHAR(400) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `categories_slug_key`(`slug`),
    INDEX `categories_active_sort_order_name_id_idx`(`active`, `sort_order`, `name`, `id`),
    INDEX `categories_sort_order_name_id_idx`(`sort_order`, `name`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subcategories` (
    `id` VARCHAR(48) NOT NULL,
    `category_id` VARCHAR(48) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` VARCHAR(300) NOT NULL DEFAULT '',
    `sort_order` INTEGER NOT NULL,
    `active` BOOLEAN NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `subcategories_category_id_sort_order_name_id_idx`(`category_id`, `sort_order`, `name`, `id`),
    UNIQUE INDEX `subcategories_category_id_slug_key`(`category_id`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `subcategories` ADD CONSTRAINT `subcategories_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
