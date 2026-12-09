export interface ShareConfig {
    enabled: boolean;
    shareId?: string;
    hideBalances: boolean;
}

export interface IUser {
    readonly _id?: string;
    name: string;
    email: string;
    password: string;
    shareConfig?: ShareConfig;
    createdAt: Date;
    updatedAt: Date;
}
