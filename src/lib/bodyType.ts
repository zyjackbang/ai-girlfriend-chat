/** 体型设定选项：两栏都只提供成年档位——返图链路会生成亲密/擦边画面，
 *  未成年人（含「幼女」「少女」等任何低龄化）体型选项一律不允许存在 */
export const BODY_AGE_OPTIONS = ["年轻成女", "成熟成女"] as const
export const BODY_SHAPE_OPTIONS = ["纤瘦", "正常", "丰满"] as const
export type BodyAgeOption = (typeof BODY_AGE_OPTIONS)[number]
export type BodyShapeOption = (typeof BODY_SHAPE_OPTIONS)[number]
